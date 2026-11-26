<?php

namespace App\Support\Imports\WordPress;

use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/**
 * Media localization pipeline: downloads in-content and featured images,
 * persists to Storage + MediaFile, rewrites HTML, maintains mappings.
 *
 * @param  \Closure  $persistMediaMapping  Injected so facade subclasses can
 *                                         override persistMediaMapping for testing (late-bound resolution).
 */
class WordPressMediaImporter
{
    /** @param \Closure(ImportRun, string, string, string, int, ?int, ?ImportMapping): void $persistMediaMapping */
    public function __construct(
        protected WordPressImportContext $ctx,
        protected \Closure $persistMediaMapping,
    ) {}

    /**
     * Structured media localization pipeline. Returns rewritten HTML plus a
     * ref table and counters. Contract: per-image exceptions never escape.
     *
     * @return array{html: string, refs: array<int, array>, media_success: int, media_skipped: int, media_failed: int, warnings: array<int, mixed>, missed_in_scope_urls: array<int, string>}
     */
    public function localizeContentMediaStructured(string $content, string $baseUrl, ImportRun $run): array
    {
        $refs = [];
        $warnings = [];
        $missed = [];
        $success = 0;
        $skipped = 0;
        $failed = 0;
        $memo = [];
        $candidates = $this->ctx->extractImageCandidates($content);

        foreach ($candidates as $candidate) {
            $attributeUrl = $candidate['attribute_url'];
            $fetchUrl = $candidate['fetch_url'];

            try {
                $scope = $this->ctx->classifyUrlScope($fetchUrl);

                if ($scope === 'external') {
                    $skipped++;
                    $warnings[] = ['type' => 'external_skipped', 'url' => $attributeUrl];
                    $refs[] = $this->ctx->baseRef($attributeUrl, null, null, 'external_skipped');

                    continue;
                }

                if ($scope === 'non_upload') {
                    $skipped++;
                    $refs[] = $this->ctx->baseRef($attributeUrl, null, null, 'external_skipped');

                    continue;
                }

                $canonicalUrl = $this->ctx->canonicalizeUrl($fetchUrl);
                $memoKey = $canonicalUrl ?? $fetchUrl;

                if (isset($memo[$memoKey])) {
                    $refs[] = $this->ctx->withCandidateMetadata($memo[$memoKey], $candidate);

                    continue;
                }

                $ref = $this->resolveMediaRef($attributeUrl, $fetchUrl, $canonicalUrl, $run);
                $ref = $this->ctx->withCandidateMetadata($ref, $candidate);
                $memo[$memoKey] = $ref;
                $refs[] = $ref;

                $disposition = $ref['disposition'];
                if ($disposition === 'localized') {
                    $success++;
                } elseif (in_array($disposition, ['external_skipped', 'non_image_skipped'], true)) {
                    $skipped++;
                    $warnings[] = ['type' => $disposition, 'url' => $attributeUrl];
                } elseif ($disposition === 'canonical_probe_failed') {
                    $warnings[] = ['type' => 'canonical_probe_failed', 'url' => $attributeUrl];
                    $success++;
                } else {
                    $failed++;
                    $missed[] = $attributeUrl;
                    $warnings[] = ['type' => $disposition, 'url' => $attributeUrl];
                }
            } catch (Throwable $e) {
                $failed++;
                $missed[] = $attributeUrl;
                $warnings[] = ['type' => 'unexpected', 'url' => $attributeUrl, 'message' => $e->getMessage()];
                $refs[] = $this->ctx->baseRef($attributeUrl, null, null, 'download_failed');
            }
        }

        $html = $this->rewriteContentHtml($content, $refs);

        foreach ($this->ctx->extractInScopeUploadUrls($html) as $url) {
            if (! in_array($url, $missed, true)) {
                $missed[] = $url;
            }
        }

        return [
            'html' => $html,
            'refs' => $refs,
            'media_success' => $success,
            'media_skipped' => $skipped,
            'media_failed' => $failed,
            'warnings' => $warnings,
            'missed_in_scope_urls' => array_values(array_unique($missed)),
        ];
    }

    /** Resolve a single in-scope upload URL. All exceptions → failed disposition. */
    public function resolveMediaRef(string $attributeUrl, string $fetchUrl, ?string $canonicalUrl, ImportRun $run): array
    {
        try {
            $ssrfOptions = $this->ctx->assertSafeMediaUrl($fetchUrl);
        } catch (\InvalidArgumentException) {
            return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, 'non_image_skipped');
        }

        $lock = null;

        try {
            // Step 1: reuse via canonical-keyed mapping.
            if ($canonicalUrl !== null) {
                $canonicalRef = $this->tryReuseExistingMedia($attributeUrl, $fetchUrl, $canonicalUrl, $run);
                if ($canonicalRef !== null) {
                    return $canonicalRef;
                }
            }

            // Step 2: probe the unsized canonical URL if it differs.
            $effectiveUrl = $fetchUrl;
            $probeFailed = false;
            if ($canonicalUrl !== null && $canonicalUrl !== $fetchUrl) {
                if (! $this->probeImage($canonicalUrl)) {
                    $probeFailed = true;
                    $canonicalUrl = null;
                    $effectiveUrl = $fetchUrl;
                } else {
                    $effectiveUrl = $canonicalUrl;
                }
            }

            // Step 3: GET + validate status + image MIME.
            $response = $this->ctx->http()->withOptions($ssrfOptions)->get($effectiveUrl);
            if ($response->failed()) {
                return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, $probeFailed ? 'canonical_probe_failed' : 'download_failed');
            }

            $body = $response->body();
            $mime = $this->ctx->extractImageMime($response->header('Content-Type'), $body);

            // Ticket-12: verified PDFs are localized too. The %PDF- magic is
            // the content check — the remote Content-Type header is never
            // trusted on its own (AUD-17 convention).
            if ($mime === null && str_starts_with($body, '%PDF-')) {
                $mime = 'application/pdf';
            }

            if ($mime === null) {
                return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, $probeFailed ? 'canonical_probe_failed' : 'non_image_skipped');
            }

            // Ticket-11 convention: verified PDF bytes are never web-served.
            $disk = $mime === 'application/pdf' ? 'local' : 'public';
            $storagePath = $this->ctx->targetPathForUrl($effectiveUrl);
            if ($disk === 'local') {
                $storagePath = $this->privatePdfPath($storagePath, $effectiveUrl);
                // Serialize allocation+persistence so concurrent imports of the
                // same source cannot overwrite each other's private bytes.
                $lock = Cache::lock('pdf-import:'.sha1($storagePath), 15);
                $lock->block(10);
            }

            if (! $this->ctx->isSafeStoredExtension($storagePath)) {
                $lock?->release();

                return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, 'non_image_skipped');
            }

            try {
                if (! Storage::disk($disk)->put($storagePath, $body)) {
                    throw new \RuntimeException('storage_put_returned_false');
                }
            } catch (Throwable $persistenceException) {
                // A failed write may still have produced a partial object.
                $this->safeDelete($storagePath, $disk);
                $lock?->release();

                return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, 'persistence_failed');
            }

            try {
                $media = MediaFile::query()->updateOrCreate(
                    ['disk' => $disk, 'path' => $storagePath],
                    [
                        'filename' => basename($storagePath),
                        // A verified PDF keeps a .pdf original name even when the
                        // source URL had a misleading suffix, so operator-facing
                        // listings and downstream consumers agree with delivery.
                        'original_name' => $this->originalNameFor($mime, $effectiveUrl, $storagePath),
                        'mime_type' => $mime,
                        'size' => strlen($body),
                        'disk' => $disk,
                        'path' => $storagePath,
                        'uploaded_by' => User::query()->value('id'),
                        'alt_text' => '',
                        'description' => $canonicalUrl ?? $effectiveUrl,
                    ]
                );
            } catch (Throwable) {
                $this->safeDelete($storagePath, $disk);
                $lock?->release();

                return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, 'persistence_failed');
            }

            try {
                ($this->persistMediaMapping)($run, $canonicalUrl ?? $effectiveUrl, $fetchUrl, $effectiveUrl, $media->id, strlen($body), null);
            } catch (Throwable) {
                $this->safeDelete($storagePath, $disk);
                try {
                    $media->forceDelete();
                } catch (Throwable) {
                }
                $lock?->release();

                return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, 'persistence_failed');
            }

            $lock?->release();

            return $this->ctx->baseRef($attributeUrl, $canonicalUrl ?? $effectiveUrl, $storagePath, $probeFailed ? 'canonical_probe_failed' : 'localized', $media->id, $mime);
        } catch (Throwable) {
            $lock?->release();

            return $this->ctx->baseRef($attributeUrl, $canonicalUrl, null, 'download_failed');
        }
    }

    /** Try to reuse an existing MediaFile via canonical then legacy mapping. */
    protected function tryReuseExistingMedia(string $attributeUrl, string $fetchUrl, string $canonicalUrl, ImportRun $run): ?array
    {
        $canonicalMapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1($canonicalUrl))
            ->where('entity_type', 'media_file')
            ->first();

        $canonicalMedia = $canonicalMapping?->entity_id
            ? MediaFile::query()->find($canonicalMapping->entity_id)
            : null;

        if ($canonicalMapping && $canonicalMedia) {
            $this->checkLegacyConflict($fetchUrl, $canonicalUrl, $canonicalMedia->id, $run);

            return $this->ctx->baseRef($attributeUrl, $canonicalUrl, $canonicalMedia->path, 'localized', $canonicalMedia->id, $canonicalMedia->mime_type);
        }

        $legacyMapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('entity_type', 'media_file')
            ->whereIn('source_id', [sha1($fetchUrl), sha1($this->ctx->legacyNormalizedUrl($fetchUrl))])
            ->first();

        $legacyMedia = $legacyMapping?->entity_id
            ? MediaFile::query()->find($legacyMapping->entity_id)
            : null;

        if ($legacyMapping && $legacyMedia) {
            $this->persistMediaMapping($run, $canonicalUrl, $fetchUrl, $fetchUrl, $legacyMedia->id, null, $legacyMapping);

            return $this->ctx->baseRef($attributeUrl, $canonicalUrl, $legacyMedia->path, 'localized', $legacyMedia->id, $legacyMedia->mime_type);
        }

        return null;
    }

    /** Detect/report legacy-vs-canonical conflict. Buffers warning for run finalization. */
    protected function checkLegacyConflict(string $originalUrl, string $canonicalUrl, int $canonicalMediaId, ImportRun $run): void
    {
        $legacyMapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('entity_type', 'media_file')
            ->whereIn('source_id', [sha1($originalUrl), sha1($this->ctx->legacyNormalizedUrl($originalUrl))])
            ->first();

        if ($legacyMapping && $legacyMapping->entity_id && (int) $legacyMapping->entity_id !== $canonicalMediaId) {
            $this->ctx->conflictWarnings[] = [
                'type' => 'canonical_legacy_conflict',
                'url' => $originalUrl,
                'canonical_url' => $canonicalUrl,
                'canonical_media_id' => $canonicalMediaId,
                'legacy_media_id' => $legacyMapping->entity_id,
            ];
        }
    }

    public function persistMediaMapping(ImportRun $run, string $canonicalUrl, string $originalUrl, string $effectiveUrl, int $mediaId, ?int $size, ?ImportMapping $legacyMapping = null): void
    {
        $meta = [
            'canonical_url' => $canonicalUrl,
            'original_url' => $originalUrl,
            'effective_url' => $effectiveUrl,
        ];

        if ($legacyMapping) {
            $meta['reused_from_legacy_mapping_id'] = $legacyMapping->id;
            $meta['legacy_source_id'] = $legacyMapping->source_id;
        }

        ImportMapping::query()->updateOrCreate(
            [
                'source_type' => 'wordpress-rest:media-url',
                'source_id' => sha1($canonicalUrl),
                'entity_type' => 'media_file',
            ],
            [
                'import_run_id' => $run->id,
                'entity_id' => $mediaId,
                'checksum' => sha1($canonicalUrl.'|'.($size ?? 0)),
                'meta_json' => $meta,
            ]
        );
    }

    /** Bounded probe of the unsized canonical URL (image MIME + 2xx). */
    public function probeImage(string $url): bool
    {
        try {
            $ssrfOptions = $this->ctx->assertSafeMediaUrl($url);
            $response = $this->ctx->http()->withOptions($ssrfOptions)->get($url);

            return ! $response->failed() && $this->ctx->extractImageMime($response->header('Content-Type')) !== null;
        } catch (Throwable) {
            return false;
        }
    }

    /** Download featured_media image. Returns null on any failure. */
    public function downloadFeaturedMedia(string $url, ImportRun $run, array $meta = []): ?string
    {
        $url = strtok($url, '?#') ?: $url;

        if (isset($this->ctx->downloadedUrlMap[$url])) {
            return $this->ctx->downloadedUrlMap[$url];
        }

        try {
            $canonicalUrl = $this->ctx->canonicalizeUrl($url) ?? $url;
            if ($this->ctx->classifyUrlScope($canonicalUrl) !== 'upload') {
                return null;
            }
            $ssrfOptions = $this->ctx->assertSafeMediaUrl($canonicalUrl);

            $mapping = ImportMapping::query()
                ->where('source_type', 'wordpress-rest:media-url')
                ->where('source_id', sha1($canonicalUrl))
                ->where('entity_type', 'media_file')
                ->first();

            if (! $mapping?->entity_id) {
                $mapping = ImportMapping::query()
                    ->where('source_type', 'wordpress-rest:media-url')
                    ->where('source_id', sha1($url))
                    ->where('entity_type', 'media_file')
                    ->first();
            }

            if ($mapping?->entity_id) {
                $media = MediaFile::query()->find($mapping->entity_id);
                if ($media) {
                    return $this->ctx->downloadedUrlMap[$url] = $media->path;
                }
            }

            $response = $this->ctx->http()->withOptions($ssrfOptions)->get($canonicalUrl);
            if ($response->failed()) {
                return null;
            }

            $body = $response->body();
            $mime = $this->ctx->extractImageMime($response->header('Content-Type'), $body);

            if ($mime === null) {
                return null;
            }

            $path = $this->ctx->targetPathForUrl($canonicalUrl);
            if (! $this->ctx->isSafeStoredExtension($path)) {
                return null;
            }

            if (! Storage::disk('public')->put($path, $body)) {
                return null;
            }

            $media = MediaFile::query()->updateOrCreate(
                ['disk' => 'public', 'path' => $path],
                [
                    'filename' => basename($path),
                    'original_name' => basename(parse_url($canonicalUrl, PHP_URL_PATH) ?: $path),
                    'mime_type' => $mime,
                    'size' => strlen($body),
                    'disk' => 'public',
                    'path' => $path,
                    'uploaded_by' => User::query()->value('id'),
                    'alt_text' => (string) ($meta['alt_text'] ?? ''),
                    'description' => $canonicalUrl,
                ]
            );

            $this->persistMediaMapping($run, $canonicalUrl, $url, $canonicalUrl, $media->id, strlen($body));

            return $this->ctx->downloadedUrlMap[$url] = $path;
        } catch (Throwable) {
            return null;
        }
    }

    /** Promote first localized inline image to featured. */
    public function promoteLeadImageToFeaturedFromRefs(array $refs): ?string
    {
        foreach ($refs as $ref) {
            if (in_array($ref['disposition'] ?? null, ['localized', 'canonical_probe_failed'], true) && ! empty($ref['storage_path'])) {
                return $ref['storage_path'];
            }
        }

        return null;
    }

    public function featuredMediaRefFromPath(string $url, string $path): ?array
    {
        $media = MediaFile::query()->where('disk', 'public')->where('path', $path)->first();

        if (! $media) {
            return null;
        }

        $fetchUrl = strtok($url, '?#') ?: $url;
        $canonicalUrl = $this->ctx->canonicalizeUrl($fetchUrl) ?? $fetchUrl;

        return $this->ctx->baseRef($fetchUrl, $canonicalUrl, $media->path, 'localized', $media->id, $media->mime_type);
    }

    /** Rewrite HTML: img[src], img[srcset], image a[href] → local Storage URLs. */
    public function rewriteContentHtml(string $content, array $refs): string
    {
        if ($content === '') {
            return $content;
        }

        $urlToStorage = [];
        foreach ($refs as $ref) {
            if (in_array($ref['disposition'] ?? null, ['localized', 'canonical_probe_failed'], true) && ! empty($ref['storage_path'])) {
                $urlToStorage[$ref['original_url']] = $ref['storage_path'];
            }
        }

        $dom = $this->ctx->loadHtmlDocument($content);
        $xpath = new \DOMXPath($dom);

        foreach ($xpath->query('//img') as $node) {
            /** @var \DOMElement $node */
            $src = trim((string) $node->getAttribute('src'));
            if ($src !== '' && isset($urlToStorage[$src])) {
                $node->setAttribute('src', Storage::url($urlToStorage[$src]));
            }
            if ($node->hasAttribute('srcset')) {
                $rewrittenSrcset = $this->rewriteSrcsetAttribute(trim((string) $node->getAttribute('srcset')), $urlToStorage);
                if ($rewrittenSrcset === null) {
                    $node->removeAttribute('srcset');
                } else {
                    $node->setAttribute('srcset', $rewrittenSrcset);
                }
            }
        }

        foreach ($xpath->query('//a[@href]') as $node) {
            /** @var \DOMElement $node */
            $href = trim((string) $node->getAttribute('href'));
            if ($href !== '' && isset($urlToStorage[$href])) {
                $node->setAttribute('href', Storage::url($urlToStorage[$href]));
            }
        }

        return $this->ctx->serializeDocument($dom, $content);
    }

    /**
     * Rebuild a srcset attribute from the ref map.
     *
     * ponytail: width source is the storage path's dimension suffix, not image
     * bytes. Upgrade path: emit local derivatives and key on real bytes.
     *
     * @param  array<string, string>  $urlToStorage
     */
    protected function rewriteSrcsetAttribute(string $srcset, array $urlToStorage): ?string
    {
        $preserved = [];
        $seenPaths = [];

        foreach ($this->ctx->parseSrcsetDescriptors($srcset) as $entry) {
            $url = $entry['url'];
            $width = $entry['width'];

            if (! isset($urlToStorage[$url])) {
                continue;
            }
            $storagePath = $urlToStorage[$url];
            $knownWidth = $this->ctx->extractWidthFromStoragePath($storagePath);

            if ($knownWidth === null || $width === null || $knownWidth !== $width) {
                continue;
            }

            if (in_array($storagePath, $seenPaths, true)) {
                return null;
            }
            $seenPaths[] = $storagePath;
            $preserved[] = Storage::url($storagePath).' '.$width.'w';
        }

        return $preserved === [] ? null : implode(', ', $preserved);
    }

    private function safeDelete(string $path, ?string $disk = null): void
    {
        try {
            Storage::disk($disk ?? 'public')->delete($path);
        } catch (Throwable) {
        }
    }

    /**
     * A verified PDF keeps a .pdf original name even when the source URL had a
     * misleading suffix, so operator-facing listings agree with delivery.
     */
    private function originalNameFor(string $mime, string $sourceUrl, string $storagePath): string
    {
        $original = basename(parse_url($sourceUrl, PHP_URL_PATH) ?: $storagePath);

        if ($mime !== 'application/pdf' || str_ends_with(strtolower($original), '.pdf')) {
            return $original;
        }

        $base = pathinfo($original, PATHINFO_FILENAME);

        return $base === '' ? basename($storagePath) : $base.'.pdf';
    }

    /**
     * Keep imported private PDFs under the already-authorized `media` root,
     * while preserving the legacy `imports/wordpress` path for images. A
     * stable /storage/{path} anchor under `media` works with the existing
     * PDF-delivery and frontend proxy allowlists without expanding either
     * security boundary.
     */
    private function privatePdfPath(string $legacyPath, string $sourceUrl): string
    {
        $path = preg_replace('~^imports/wordpress/~', 'media/wordpress/', $legacyPath, 1);
        if (! is_string($path) || ! str_starts_with($path, 'media/wordpress/')) {
            throw new \RuntimeException('Unable to allocate a safe imported PDF path.');
        }

        // Source filenames can lie (e.g. PDF bytes named photo.jpg). Normalize
        // the logical suffix so the existing PDF proxy identifies this as a
        // protected PDF request and sends it through PDF-specific no-store /
        // denial handling.
        $path = dirname($path).'/'.pathinfo($path, PATHINFO_FILENAME).'.pdf';

        if (! $this->pathIsOccupied($path)) {
            return $path;
        }

        $directory = dirname($path);
        $filename = pathinfo($path, PATHINFO_FILENAME);
        $extension = pathinfo($path, PATHINFO_EXTENSION);
        $suffix = substr(sha1($sourceUrl), 0, 12);
        $candidate = $directory.'/'.$filename.'-'.$suffix.($extension !== '' ? '.'.$extension : '');
        if (! $this->pathIsOccupied($candidate)) {
            return $candidate;
        }

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $candidate = $directory.'/'.Str::random(40).($extension !== '' ? '.'.$extension : '');
            if (! $this->pathIsOccupied($candidate)) {
                return $candidate;
            }
        }

        throw new \RuntimeException('Unable to allocate a safe imported PDF path.');
    }

    private function pathIsOccupied(string $path): bool
    {
        return Storage::disk('public')->exists($path)
            || Storage::disk('local')->exists($path)
            || MediaFile::query()->where('path', $path)->exists();
    }
}
