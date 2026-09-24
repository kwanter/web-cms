<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\MediaFile;
use FilesystemIterator;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use RuntimeException;
use SplFileInfo;
use Throwable;

/**
 * Read-only inventory and journaled relocation for legacy public PDF bytes.
 *
 * `inventory()` performs no writes. `apply()` is a separately gated operation:
 * it journals each item, verifies the private copy by size and SHA-256, then
 * updates an indexed MediaFile, and only then removes the web-served copies.
 * A rerun resumes from the journal/private copy; public bytes are never
 * recreated as a rollback. Production use stays operator-owned (T00 evidence
 * and T14 rehearsal), outside this service.
 */
final class PdfMigrationService
{
    private const JOURNAL_FILENAME = '.pdf-migration-journal.json';

    private const JOURNAL_VERSION = 1;

    private const PDF_MAGIC = '%PDF-';

    private const ROUTABLE_PATH_PATTERN = '~^(?:attachments|media)/(?:[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$~D';

    /**
     * @param  list<string>  $additionalWebRoots
     * @param  list<string>  $includePaths
     * @return array<string, mixed>
     */
    public function inventory(string $publicRoot, string $privateRoot, array $additionalWebRoots = [], array $includePaths = []): array
    {
        $publicRoot = $this->resolveDirectory($publicRoot, 'Configured public disk root');
        $privateRoot = $this->resolveDirectory($privateRoot, 'Private disk root');
        $includePaths = $this->normalizeIncludePaths($includePaths);

        $roots = [];
        $rootAliases = [];
        $blockers = [];

        foreach (array_merge([$publicRoot], $additionalWebRoots) as $index => $inputRoot) {
            $root = $this->resolveDirectory($inputRoot, 'Web root');
            if (in_array($root, array_column($roots, 'path'), true)) {
                $rootAliases[] = ['provided_path' => $inputRoot, 'canonical_path' => $root];

                continue;
            }

            foreach ($roots as $existingRoot) {
                if ($this->pathsOverlap($root, $existingRoot['path'])) {
                    $blockers[] = [
                        'type' => 'overlapping_web_roots',
                        'path' => $root,
                        'other_root' => $existingRoot['path'],
                    ];
                }
            }

            if ($this->pathsOverlap($privateRoot, $root)) {
                $blockers[] = [
                    'type' => 'private_root_overlaps_web_root',
                    'private_root' => $privateRoot,
                    'web_root' => $root,
                ];
            }

            $roots[] = [
                'label' => $index === 0 ? 'configured-public' : 'web-root-'.$index,
                'path' => $root,
            ];
        }

        $recordsByPath = $this->mediaRecordsByPath();
        $sourcesByPath = [];
        $seenPaths = [];

        foreach ($roots as $root) {
            try {
                $iterator = new RecursiveIteratorIterator(
                    new RecursiveDirectoryIterator($root['path'], FilesystemIterator::SKIP_DOTS),
                    RecursiveIteratorIterator::SELF_FIRST,
                );
            } catch (Throwable $exception) {
                $blockers[] = [
                    'type' => 'root_unreadable',
                    'path' => $root['path'],
                    'message' => $exception->getMessage(),
                ];

                continue;
            }

            /** @var SplFileInfo $entry */
            foreach ($iterator as $entry) {
                $absolutePath = $entry->getPathname();
                $relativePath = $this->relativePath($root['path'], $absolutePath);

                if ($entry->isLink() && $entry->isDir()) {
                    $blockers[] = [
                        'type' => 'symlink_directory',
                        'relative_path' => $relativePath,
                        'source_root' => $root['label'],
                    ];

                    continue;
                }

                if ($entry->isDir()) {
                    continue;
                }

                $seenPaths[$relativePath] = true;
                $records = $recordsByPath[$relativePath] ?? [];
                $extensionIsPdf = strtolower(pathinfo($relativePath, PATHINFO_EXTENSION)) === 'pdf';
                $storedAsPdf = count(array_filter(
                    $records,
                    static fn (array $record): bool => $record['mime_type'] === 'application/pdf',
                )) > 0;

                $magic = $this->hasPdfMagic($absolutePath);
                if ($magic === null) {
                    // Never silently skip an unreadable file: it may be a PDF
                    // with an atypical extension and no MediaFile row.
                    $blockers[] = [
                        'type' => 'source_unreadable',
                        'relative_path' => $relativePath,
                        'source_root' => $root['label'],
                    ];

                    continue;
                }

                if (! $magic && ! $extensionIsPdf && ! $storedAsPdf) {
                    continue;
                }

                $size = @filesize($absolutePath);
                $sha256 = @hash_file('sha256', $absolutePath);
                if (! is_int($size) || ! is_string($sha256)) {
                    $blockers[] = [
                        'type' => 'source_unreadable',
                        'relative_path' => $relativePath,
                        'source_root' => $root['label'],
                    ];

                    continue;
                }

                $source = [
                    'absolute_path' => $absolutePath,
                    'relative_path' => $relativePath,
                    'source_root' => $root['label'],
                    'source_root_path' => $root['path'],
                    'sha256' => $sha256,
                    'size' => $size,
                    'verified_pdf' => $magic,
                    'is_symlink' => $entry->isLink(),
                ];

                if ($entry->isLink()) {
                    $target = realpath($absolutePath);
                    $blockers[] = [
                        'type' => $target !== false && $this->pathWithinAnyRoot($target, $roots)
                            ? 'symlink_pdf_alias'
                            : 'symlink_escape',
                        'relative_path' => $relativePath,
                        'source_root' => $root['label'],
                        'target' => $target === false ? null : $target,
                    ];
                    $source['symlink_target'] = $target === false ? null : $target;
                }

                $sourcesByPath[$relativePath][$sha256][] = $source;
            }
        }

        $items = [];
        foreach ($sourcesByPath as $relativePath => $hashGroups) {
            $records = $recordsByPath[$relativePath] ?? [];
            $multipleHashes = count($hashGroups) > 1;

            foreach ($hashGroups as $sha256 => $sources) {
                $verified = count(array_filter(
                    $sources,
                    static fn (array $source): bool => $source['verified_pdf'],
                )) === count($sources);
                $classification = $this->classify(
                    $relativePath,
                    $sha256,
                    $verified,
                    $sources,
                    $records,
                    $multipleHashes,
                    $privateRoot,
                );
                $recordId = count($records) === 1 && ! $multipleHashes ? $records[0]['id'] : null;
                $routable = in_array($classification, ['verified_indexed_pdf', 'indexed_pdf', 'already_private_pdf'], true);

                $items[] = [
                    'key' => hash('sha256', $relativePath."\0".$sha256),
                    'relative_path' => $relativePath,
                    'sha256' => $sha256,
                    'size' => $sources[0]['size'],
                    'extension' => strtolower(pathinfo($relativePath, PATHINFO_EXTENSION)),
                    'verified_pdf' => $verified,
                    'stored_mimes' => array_values(array_unique(array_column($records, 'mime_type'))),
                    'media_ids' => array_map(static fn (array $record): int => $record['id'], $records),
                    'media_update_id' => $recordId,
                    'record_disk' => $records[0]['disk'] ?? null,
                    'classification' => $classification,
                    'target_path' => $routable
                        ? $relativePath
                        : $this->quarantinePath($relativePath, $sha256, $verified, $privateRoot),
                    'sources' => $sources,
                ];
            }
        }

        foreach ($recordsByPath as $relativePath => $records) {
            if (isset($seenPaths[$relativePath])) {
                continue;
            }
            $publicPdfRecords = array_values(array_filter(
                $records,
                static fn (array $record): bool => $record['disk'] === 'public'
                    && $record['mime_type'] === 'application/pdf',
            ));
            if ($publicPdfRecords === []) {
                continue;
            }

            $record = $publicPdfRecords[0];
            $blockers[] = ['type' => 'indexed_pdf_source_missing', 'relative_path' => $relativePath];
            $items[] = [
                'key' => hash('sha256', $relativePath."\0missing\0".$record['id']),
                'relative_path' => $relativePath,
                'sha256' => null,
                'size' => $record['size'],
                'extension' => strtolower(pathinfo($relativePath, PATHINFO_EXTENSION)),
                'verified_pdf' => false,
                'stored_mimes' => array_values(array_unique(array_column($records, 'mime_type'))),
                'media_ids' => array_map(static fn (array $record): int => $record['id'], $records),
                'media_update_id' => null,
                'record_disk' => $record['disk'],
                'classification' => 'missing_source',
                'target_path' => null,
                'sources' => [],
            ];
        }

        if ($includePaths !== []) {
            // Rehearsal scoping: only items under the supplied relative
            // prefixes are eligible for mutation. Out-of-scope bytes are
            // reported as untouched and never moved.
            $items = array_values(array_filter($items, static function (array $item) use ($includePaths): bool {
                foreach ($includePaths as $prefix) {
                    $relativePath = (string) $item['relative_path'];
                    if ($relativePath === $prefix || str_starts_with($relativePath, $prefix.'/')) {
                        return true;
                    }
                }

                return false;
            }));
        }

        return [
            'mode' => 'dry-run',
            'coverage_note' => 'Only the configured public disk root and explicitly supplied web roots were scanned; reconcile this list with approved T00 host evidence.',
            'public_root' => $publicRoot,
            'private_root' => $privateRoot,
            'web_roots' => array_column($roots, 'path'),
            'root_aliases' => $rootAliases,
            'blockers' => $blockers,
            'include_paths' => $includePaths,
            'classification_counts' => $this->classificationCounts($items),
            'duplicate_groups' => $this->duplicateGroups($items),
            'items' => $items,
        ];
    }

    /**
     * @param  array<string, mixed>  $inventory
     * @return array<string, mixed>
     */
    public function apply(array $inventory): array
    {
        $privateRoot = (string) ($inventory['private_root'] ?? '');
        $journalPath = $privateRoot.DIRECTORY_SEPARATOR.self::JOURNAL_FILENAME;

        if (($inventory['blockers'] ?? []) !== []) {
            return [
                'mode' => 'apply',
                'ok' => false,
                'completed' => 0,
                'quarantined' => 0,
                'blockers' => $inventory['blockers'],
                'errors' => [],
                'items' => [],
            ];
        }

        try {
            $journal = $this->readJournal($journalPath);
            if ($this->reconcileJournal($journal, $privateRoot)) {
                $this->writeJournal($journalPath, $journal);
            }
        } catch (Throwable $exception) {
            return [
                'mode' => 'apply',
                'ok' => false,
                'completed' => 0,
                'quarantined' => 0,
                'blockers' => [],
                'errors' => [['message' => $exception->getMessage()]],
                'items' => [],
            ];
        }

        $completed = 0;
        $quarantined = 0;
        $errors = [];
        $results = [];

        foreach ($inventory['items'] as $item) {
            if ($item['sources'] === [] || ! is_string($item['sha256'])) {
                continue;
            }

            $key = (string) $item['key'];
            $targetPath = (string) $item['target_path'];

            // A destination collision is refused before any journal entry or
            // mutation: existing private bytes and the public source both stay
            // put, so nothing needs to be resumable.
            if (in_array($item['classification'], ['destination_collision_pdf', 'collision_pdf'], true)) {
                // Both collision classes refuse before any mutation: indexed
                // MediaFile rows would otherwise keep pointing at deleted
                // public bytes, and quarantine copies are not resumable state.
                $errors[] = [
                    'relative_path' => $item['relative_path'],
                    'message' => $item['classification'] === 'collision_pdf'
                        ? 'Path has conflicting MediaFile records or bytes; refusing to migrate.'
                        : 'Private destination collision; refusing to overwrite existing bytes.',
                    'journal_status' => 'not_persisted',
                ];
                $results[] = [
                    'relative_path' => $item['relative_path'],
                    'classification' => $item['classification'],
                    'target_path' => $targetPath,
                    'status' => 'not_persisted',
                    'error' => $item['classification'] === 'collision_pdf'
                        ? 'Path has conflicting MediaFile records or bytes; refusing to migrate.'
                        : 'Private destination collision; refusing to overwrite existing bytes.',
                ];

                continue;
            }

            $journal['entries'][$key] = [
                'key' => $key,
                'relative_path' => $item['relative_path'],
                'sha256' => $item['sha256'],
                'size' => $item['size'],
                'target_path' => $targetPath,
                'classification' => $item['classification'],
                'media_update_id' => $item['media_update_id'],
                'sources' => array_column($item['sources'], 'absolute_path'),
                'status' => 'planned',
            ];

            try {
                $this->writeJournal($journalPath, $journal);
                $this->ensurePrivateCopy($privateRoot, $item, $targetPath);
                $journal['entries'][$key]['status'] = 'copied';
                $this->writeJournal($journalPath, $journal);

                if (is_int($item['media_update_id'])) {
                    $this->updateMediaFile($item, $targetPath);
                    $journal['entries'][$key]['status'] = 'record_updated';
                } else {
                    $journal['entries'][$key]['status'] = 'quarantined';
                }
                $this->writeJournal($journalPath, $journal);

                foreach ($item['sources'] as $source) {
                    $this->removePublicSource($source, (string) $item['sha256']);
                }

                $journal['entries'][$key]['status'] = 'complete';
                $this->writeJournal($journalPath, $journal);

                $completed++;
                if (! in_array($item['classification'], ['verified_indexed_pdf', 'indexed_pdf', 'already_private_pdf'], true)) {
                    $quarantined++;
                }
                $results[] = [
                    'relative_path' => $item['relative_path'],
                    'classification' => $item['classification'],
                    'target_path' => $targetPath,
                    'status' => 'complete',
                ];
            } catch (Throwable $exception) {
                $errors[] = [
                    'relative_path' => $item['relative_path'],
                    'message' => $exception->getMessage(),
                    'journal_status' => $journal['entries'][$key]['status'],
                ];
                $results[] = [
                    'relative_path' => $item['relative_path'],
                    'classification' => $item['classification'],
                    'target_path' => $targetPath,
                    'status' => $journal['entries'][$key]['status'],
                    'error' => $exception->getMessage(),
                ];
            }
        }

        return [
            'mode' => 'apply',
            'ok' => $errors === [],
            'completed' => $completed,
            'quarantined' => $quarantined,
            'blockers' => [],
            'errors' => $errors,
            'items' => $results,
            'journal_path' => $journalPath,
        ];
    }

    private function resolveDirectory(string $path, string $label): string
    {
        $realPath = realpath($path);
        if ($realPath === false || ! is_dir($realPath)) {
            throw new RuntimeException("{$label} is missing or is not a directory: {$path}");
        }

        return rtrim($realPath, DIRECTORY_SEPARATOR) ?: DIRECTORY_SEPARATOR;
    }

    private function pathsOverlap(string $left, string $right): bool
    {
        return $this->pathWithin($left, $right) || $this->pathWithin($right, $left);
    }

    private function pathWithin(string $path, string $root): bool
    {
        $trimmedRoot = rtrim($root, DIRECTORY_SEPARATOR) ?: DIRECTORY_SEPARATOR;
        if ($path === $trimmedRoot) {
            return true;
        }

        $prefix = $trimmedRoot === DIRECTORY_SEPARATOR
            ? DIRECTORY_SEPARATOR
            : $trimmedRoot.DIRECTORY_SEPARATOR;

        return str_starts_with($path, $prefix);
    }

    /** @param list<array{label: string, path: string}> $roots */
    private function pathWithinAnyRoot(string $path, array $roots): bool
    {
        foreach ($roots as $root) {
            if ($this->pathWithin($path, $root['path'])) {
                return true;
            }
        }

        return false;
    }

    private function relativePath(string $root, string $absolutePath): string
    {
        $prefix = rtrim($root, DIRECTORY_SEPARATOR);
        $prefix = $prefix === '' ? DIRECTORY_SEPARATOR : $prefix.DIRECTORY_SEPARATOR;
        if (! str_starts_with($absolutePath, $prefix)) {
            throw new RuntimeException('Scanned file escaped its declared web root.');
        }

        return str_replace(DIRECTORY_SEPARATOR, '/', substr($absolutePath, strlen($prefix)));
    }

    private function hasPdfMagic(string $path): ?bool
    {
        $stream = @fopen($path, 'rb');
        if ($stream === false) {
            return null;
        }

        try {
            $prefix = fread($stream, strlen(self::PDF_MAGIC));
        } finally {
            fclose($stream);
        }

        return is_string($prefix) ? $prefix === self::PDF_MAGIC : null;
    }

    private function isRoutablePath(string $relativePath): bool
    {
        return preg_match(self::ROUTABLE_PATH_PATTERN, $relativePath) === 1;
    }

    /**
     * Rehearsal scoping: prefixes must be relative, non-empty, and free of
     * ".." segments so a scoped run can never address bytes outside the roots.
     *
     * @param  list<string>  $includePaths
     * @return list<string>
     */
    private function normalizeIncludePaths(array $includePaths): array
    {
        $normalized = [];
        foreach ($includePaths as $includePath) {
            $includePath = trim((string) $includePath);
            if ($includePath === '' || str_starts_with($includePath, '/') || in_array('..', explode('/', $includePath), true)) {
                throw new InvalidArgumentException('--include-path must be a non-empty relative path without ".." segments.');
            }
            $normalized[] = rtrim($includePath, '/');
        }

        return array_values(array_unique($normalized));
    }

    /** @return array<string, list<array{id: int, disk: string, mime_type: string, size: int}>> */
    private function mediaRecordsByPath(): array
    {
        $records = [];
        MediaFile::withTrashed()
            ->select(['id', 'disk', 'path', 'mime_type', 'size'])
            ->chunkById(500, function ($mediaFiles) use (&$records): void {
                foreach ($mediaFiles as $mediaFile) {
                    $records[$mediaFile->path][] = [
                        'id' => (int) $mediaFile->id,
                        'disk' => (string) $mediaFile->disk,
                        'mime_type' => (string) $mediaFile->mime_type,
                        'size' => (int) $mediaFile->size,
                    ];
                }
            });

        return $records;
    }

    /**
     * @param  list<array<string, mixed>>  $sources
     * @param  list<array<string, mixed>>  $records
     */
    private function classify(
        string $relativePath,
        string $sha256,
        bool $verified,
        array $sources,
        array $records,
        bool $multipleHashes,
        string $privateRoot,
    ): string {
        if ($multipleHashes || count($records) > 1) {
            return 'collision_pdf';
        }
        if (count(array_filter($sources, static fn (array $source): bool => $source['is_symlink'])) > 0) {
            return 'symlink_pdf';
        }
        if (! $verified) {
            return 'unverified_pdf';
        }
        if ($records === []) {
            return 'unindexed_pdf';
        }

        $record = $records[0];
        $privatePath = $this->absolutePrivatePath($privateRoot, $relativePath);

        if ($record['disk'] === 'public') {
            if (! $this->isRoutablePath($relativePath)) {
                return 'unroutable_pdf';
            }

            return is_file($privatePath) && ! $this->hashMatches($privatePath, $sha256)
                ? 'destination_collision_pdf'
                : 'verified_indexed_pdf';
        }

        if ($record['disk'] === 'local') {
            if (! is_file($privatePath)) {
                // The private copy went missing while a public copy survives at
                // the same relative path: restore it in place so the record's
                // logical URL keeps working (target = the source path itself).
                return 'indexed_pdf';
            }

            return $this->hashMatches($privatePath, $sha256)
                ? 'already_private_pdf'
                : 'destination_collision_pdf';
        }

        return 'collision_pdf';
    }

    private function hashMatches(string $path, string $sha256): bool
    {
        $hash = @hash_file('sha256', $path);

        return is_string($hash) && hash_equals($sha256, $hash);
    }

    private function absolutePrivatePath(string $privateRoot, string $relativePath): string
    {
        if ($relativePath === ''
            || str_starts_with($relativePath, '/')
            || str_contains($relativePath, '\\')
            || in_array('..', explode('/', $relativePath), true)
            || in_array('.', explode('/', $relativePath), true)) {
            throw new RuntimeException('Invalid private storage path in PDF migration.');
        }

        return rtrim($privateRoot, DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR
            .str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
    }

    private function quarantinePath(string $relativePath, string $sha256, bool $verified, string $privateRoot): string
    {
        $suffix = $verified ? 'pdf' : 'bin';
        $relativeHash = substr(hash('sha256', $relativePath), 0, 16);
        $candidate = 'quarantine/legacy-pdfs/'.substr($sha256, 0, 2).'/'.$sha256.'-'.$relativeHash.'.'.$suffix;

        if ($this->hashMatches($this->absolutePrivatePath($privateRoot, $candidate), $sha256)) {
            return $candidate;
        }

        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $alternative = 'quarantine/legacy-pdfs/'.substr($sha256, 0, 2)
                .'/'.$sha256.'-'.$relativeHash.'-'.$attempt.'.'.$suffix;
            $alternativeAbsolute = $this->absolutePrivatePath($privateRoot, $alternative);
            if (! is_file($alternativeAbsolute) && ! is_link($alternativeAbsolute)) {
                return $alternative;
            }
        }

        return 'quarantine/legacy-pdfs/'.substr($sha256, 0, 2)
            .'/'.$sha256.'-'.$relativeHash.'-'.bin2hex(random_bytes(4)).'.'.$suffix;
    }

    /**
     * @param  list<array<string, mixed>>  $items
     * @return list<array{sha256: string, relative_paths: list<string>}>
     */
    private function duplicateGroups(array $items): array
    {
        $pathsByHash = [];
        foreach ($items as $item) {
            if (! $item['verified_pdf'] || ! is_string($item['sha256'])) {
                continue;
            }
            $pathsByHash[$item['sha256']][] = $item['relative_path'];
        }

        $groups = [];
        foreach ($pathsByHash as $sha256 => $paths) {
            $uniquePaths = array_values(array_unique($paths));
            if (count($uniquePaths) > 1) {
                $groups[] = ['sha256' => $sha256, 'relative_paths' => $uniquePaths];
            }
        }

        return $groups;
    }

    /**
     * @param  list<array<string, mixed>>  $items
     * @return array<string, int>
     */
    private function classificationCounts(array $items): array
    {
        $counts = [];
        foreach ($items as $item) {
            $classification = (string) $item['classification'];
            $counts[$classification] = ($counts[$classification] ?? 0) + 1;
        }
        ksort($counts);

        return $counts;
    }

    /** @return array<string, mixed> */
    private function readJournal(string $journalPath): array
    {
        // Reject symlinks (including dangling ones) before the existence check:
        // is_file() is false for a dangling link, which would otherwise let the
        // journal be silently replaced.
        if (is_link($journalPath)) {
            throw new RuntimeException('PDF migration journal must not be a symlink.');
        }
        if (! is_file($journalPath)) {
            return ['version' => self::JOURNAL_VERSION, 'entries' => []];
        }

        $journal = json_decode((string) file_get_contents($journalPath), true);
        if (! is_array($journal)
            || ($journal['version'] ?? null) !== self::JOURNAL_VERSION
            || ! is_array($journal['entries'] ?? null)) {
            throw new RuntimeException('PDF migration journal is invalid; reconcile it before applying.');
        }

        return $journal;
    }

    /** @param array<string, mixed> $journal */
    private function writeJournal(string $journalPath, array $journal): void
    {
        $temporary = $journalPath.'.tmp-'.bin2hex(random_bytes(6));
        $contents = json_encode($journal, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        if (file_put_contents($temporary, $contents, LOCK_EX) === false) {
            throw new RuntimeException('Unable to write the private PDF migration journal.');
        }
        if (! @rename($temporary, $journalPath)) {
            @unlink($temporary);
            throw new RuntimeException('Unable to atomically update the private PDF migration journal.');
        }
    }

    /** @param array<string, mixed> $journal */
    private function reconcileJournal(array &$journal, string $privateRoot): bool
    {
        $changed = false;
        foreach ($journal['entries'] as &$entry) {
            if (! in_array($entry['status'] ?? null, ['record_updated', 'quarantined'], true)) {
                continue;
            }

            $sourcesGone = true;
            foreach ($entry['sources'] ?? [] as $sourcePath) {
                if (file_exists($sourcePath) || is_link($sourcePath)) {
                    $sourcesGone = false;
                    break;
                }
            }

            $target = $this->absolutePrivatePath($privateRoot, (string) ($entry['target_path'] ?? ''));
            if ($sourcesGone && $this->hashMatches($target, (string) ($entry['sha256'] ?? ''))) {
                $entry['status'] = 'complete';
                $changed = true;
            }
        }
        unset($entry);

        return $changed;
    }

    /** @param array<string, mixed> $item */
    private function ensurePrivateCopy(string $privateRoot, array $item, string $targetPath): void
    {
        $target = $this->absolutePrivatePath($privateRoot, $targetPath);
        $sha256 = (string) $item['sha256'];

        if (is_link($target)) {
            throw new RuntimeException('Private destination is a symlink; refusing to overwrite.');
        }
        if (is_file($target)) {
            if ($this->hashMatches($target, $sha256)) {
                return;
            }

            throw new RuntimeException('Private destination collision; refusing to overwrite existing bytes.');
        }

        $this->ensurePrivateDirectory($privateRoot, dirname($targetPath));

        $sourcePath = null;
        foreach ($item['sources'] as $source) {
            $candidate = (string) $source['absolute_path'];
            if (is_file($candidate) && ! is_link($candidate)) {
                $sourcePath = $candidate;
                break;
            }
        }
        if ($sourcePath === null) {
            throw new RuntimeException('All inventoried public PDF sources disappeared before copy.');
        }
        if (! $this->hashMatches($sourcePath, $sha256)) {
            throw new RuntimeException('Public PDF source changed after inventory.');
        }

        // Exclusive create: a concurrent migration must never overwrite bytes
        // at this path (the inventory-time collision check is only advisory).
        $in = @fopen($sourcePath, 'rb');
        if ($in === false) {
            throw new RuntimeException('Public PDF source became unreadable before copy.');
        }

        $out = @fopen($target, 'xb');
        if ($out === false) {
            fclose($in);

            // 'xb' failed: the target already exists (concurrent creator) or
            // is not writable. Never unlink bytes we did not create.
            throw new RuntimeException('Private destination collision; refusing to overwrite existing bytes.');
        }

        try {
            $copied = stream_copy_to_stream($in, $out);
            fflush($out);
        } catch (Throwable $exception) {
            fclose($in);
            fclose($out);
            @unlink($target);

            throw $exception;
        }
        fclose($in);
        fclose($out);

        if ($copied === false || $copied !== $item['size'] || ! $this->hashMatches($target, $sha256)) {
            @unlink($target);

            throw new RuntimeException('Private PDF copy failed checksum verification.');
        }
    }

    private function ensurePrivateDirectory(string $privateRoot, string $relativeDirectory): void
    {
        $current = rtrim($privateRoot, DIRECTORY_SEPARATOR);
        foreach (explode('/', $relativeDirectory) as $segment) {
            if ($segment === '' || $segment === '.') {
                continue;
            }
            if ($segment === '..') {
                throw new RuntimeException('Invalid private destination directory.');
            }
            $current .= DIRECTORY_SEPARATOR.$segment;
            if (is_link($current)) {
                throw new RuntimeException('Private destination directory contains a symlink.');
            }
            if (! is_dir($current) && ! @mkdir($current, 0750) && ! is_dir($current)) {
                throw new RuntimeException('Unable to create a private PDF destination directory.');
            }
            $real = realpath($current);
            if ($real === false || ! $this->pathWithin($real, $privateRoot)) {
                throw new RuntimeException('Private PDF destination escaped the configured private root.');
            }
        }
    }

    /** @param array<string, mixed> $item */
    private function updateMediaFile(array $item, string $targetPath): void
    {
        $mediaFileId = $item['media_update_id'] ?? null;
        if (! is_int($mediaFileId)) {
            return;
        }

        DB::transaction(function () use ($item, $targetPath, $mediaFileId): void {
            $mediaFile = MediaFile::withTrashed()->whereKey($mediaFileId)->lockForUpdate()->first();
            if ($mediaFile === null) {
                throw new RuntimeException('Indexed MediaFile disappeared during migration.');
            }

            $expectedOriginalPath = $mediaFile->disk === 'public' && $mediaFile->path === $item['relative_path'];
            $alreadyMigrated = $mediaFile->disk === 'local' && $mediaFile->path === $targetPath;
            if (! $expectedOriginalPath && ! $alreadyMigrated) {
                throw new RuntimeException('MediaFile changed after inventory; source was left untouched.');
            }

            $mediaFile->forceFill([
                'disk' => 'local',
                'path' => $targetPath,
                'size' => $item['size'],
                ...($item['verified_pdf'] ? ['mime_type' => 'application/pdf'] : []),
            ])->save();
        });
    }

    /** @param array<string, mixed> $source */
    private function removePublicSource(array $source, string $expectedHash): void
    {
        $path = (string) $source['absolute_path'];
        if (! file_exists($path) && ! is_link($path)) {
            return;
        }
        if (is_link($path) || ! is_file($path)) {
            throw new RuntimeException('Public source changed into a symlink or non-file; refusing removal.');
        }

        $root = (string) ($source['source_root_path'] ?? '');
        $real = realpath($path);
        if ($real === false || $root === '' || ! $this->pathWithin($real, $root)) {
            throw new RuntimeException('Public PDF source escaped its inventoried web root.');
        }
        if (! $this->hashMatches($path, $expectedHash)) {
            throw new RuntimeException('Public PDF source changed after inventory; refusing removal.');
        }
        if (! @unlink($path) && file_exists($path)) {
            throw new RuntimeException('Unable to remove a verified public PDF copy.');
        }
    }
}
