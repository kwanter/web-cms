<?php

declare(strict_types=1);

namespace App\Services\Media;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Support\LikePattern;
use App\Support\Media\MediaUsageResolver;
use App\Support\SafeFilename;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletingScope;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use ZipArchive;

/**
 * MediaFile business logic that spans multiple operations: bulk operations,
 * zip export, usage resolution, rename, and permanent deletion. Single-item
 * upload/replace/trash live in the Actions classes; controllers stay thin HTTP
 * adapters that validate, authorize, delegate, and shape responses.
 */
class MediaFileService
{
    public function __construct(
        private readonly MediaUsageResolver $usageResolver,
    ) {}

    /**
     * Apply the shared type/search filters used by index() and getTrash().
     *
     * @param  Builder<MediaFile>  $query
     */
    public function applyFilters(Request $request, Builder $query): void
    {
        $type = $request->query('type');
        if ($type === 'file') {
            // Non-image, non-video files (documents, archives, audio, etc.) — used by the editor's Perpustakaan tab
            $query->whereNot(fn ($q) => $q->where('mime_type', 'like', 'image/%')
                ->orWhere('mime_type', 'like', 'video/%'));
        } elseif ($type) {
            $query->where('mime_type', 'like', match ($type) {
                'image' => 'image/%',
                'video' => 'video/%',
                'pdf' => 'application/pdf',
                'document' => 'application/%',
                default => LikePattern::contains((string) $type),
            });
        }

        if ($search = $request->query('search')) {
            $query->where('original_name', 'like', LikePattern::contains((string) $search));
        }
    }

    /**
     * Rename the MediaFile, preserving the original extension.
     *
     * @return array{old_name: string, new_name: string}
     */
    public function rename(MediaFile $mediaFile, string $filename): array
    {
        $extension = pathinfo($mediaFile->original_name, PATHINFO_EXTENSION);
        $newFilename = $filename;
        if (! str_ends_with($newFilename, ".{$extension}")) {
            $newFilename = "{$newFilename}.{$extension}";
        }

        $oldName = (string) $mediaFile->getOriginal('original_name');
        $mediaFile->update(['original_name' => $newFilename]);

        return ['old_name' => $oldName, 'new_name' => $newFilename];
    }

    /**
     * Permanently remove the file content from disk and soft-delete the record
     * with an expiry so the media purge can reap it. Caller is responsible for
     * the usage safety check.
     */
    public function destroy(MediaFile $mediaFile): void
    {
        DB::transaction(function () use ($mediaFile): void {
            if (Storage::disk($mediaFile->disk)->exists($mediaFile->path)) {
                Storage::disk($mediaFile->disk)->delete($mediaFile->path);
            }

            // Bookkeeping: an expiry makes the soft-deleted row reapable by
            // emptyTrash(); without it the row is immortal (audit P4 / S4).
            $mediaFile->trash_expires_at = now()->addDays(30);
            $mediaFile->save();
            $mediaFile->delete();
        });
    }

    /**
     * Permanently delete all expired trashed files (skipping any still in use).
     *
     * Rows trashed before `trash_expires_at` existed (bulkDelete legacy rows)
     * carry a NULL expiry, which `NULL < now()` never matches; they are reaped
     * off `deleted_at` instead.
     *
     * @return array{deleted: int, protected: Collection<int, MediaFile>}
     */
    public function emptyTrash(): array
    {
        return $this->forceDeleteTrashed(
            MediaFile::onlyTrashed()
                ->where(function (Builder $query): void {
                    $query->where('trash_expires_at', '<', now())
                        ->orWhere(function (Builder $query): void {
                            $query->whereNull('trash_expires_at')
                                ->where('deleted_at', '<', now()->subDays(30));
                        });
                })
                ->get()
        );
    }

    /**
     * Permanently delete the supplied trashed media files, skipping any still
     * referenced by posts, collections, or homepage slides.
     *
     * @param  Collection<int, MediaFile>  $files
     * @return array{deleted: int, protected: Collection<int, MediaFile>}
     */
    public function forceDeleteTrashed(Collection $files): array
    {
        $fileIds = $files->pluck('id')->map(fn ($id): int => (int) $id)->all();
        $usedIds = $this->usageResolver->usedMediaFileIds($fileIds);

        if ($fileIds !== []) {
            foreach (GalleryItem::query()->whereIn('media_file_id', $fileIds)->pluck('media_file_id') as $linkedMediaId) {
                $usedIds[(int) $linkedMediaId] = true;
            }
        }

        $protected = $files->filter(fn (MediaFile $file): bool => isset($usedIds[(int) $file->id]));
        $deletable = $files->reject(fn (MediaFile $file): bool => isset($usedIds[(int) $file->id]));

        $deleted = DB::transaction(function () use ($deletable): int {
            $count = 0;
            foreach ($deletable as $file) {
                if (Storage::disk($file->disk)->exists($file->path)) {
                    Storage::disk($file->disk)->delete($file->path);
                }
                $file->forceDelete();
                $count++;
            }

            return $count;
        });

        return ['deleted' => $deleted, 'protected' => $protected];
    }

    /**
     * Permanently delete trashed gallery items. Backing files that are still
     * referenced are preserved (item detached, file kept) — parity with the
     * media-side empty-trash protection. Unreferenced files lose disk + row.
     *
     * Protection counts post/collection references AND other live gallery
     * links sharing the same backing file: force-deleting the media would
     * cascade a hard delete onto those live siblings via MediaFile::deleted.
     *
     * @param  array<int, int|string>|null  $ids  restrict to these gallery item ids (null = all trashed)
     * @return array{deleted: int, protected: int}
     */
    public function purgeGalleryTrash(bool $onlyExpired, ?array $ids = null): array
    {
        $query = GalleryItem::onlyTrashed();
        if ($onlyExpired) {
            $query->where('trash_expires_at', '<', now());
        }
        if ($ids !== null) {
            $query->whereIn('id', $ids);
        }

        $items = $query
            ->with(['mediaFile' => fn ($q) => $q->withoutGlobalScope(SoftDeletingScope::class)])
            ->get();

        // Backing-file ids referenced by the trashed items. getRelationValue
        // + instanceof instead of a nullsafe property read: the relation is
        // nullable at runtime (dangling media_file_id), which Larastan's
        // eager-load inference hides from a direct property access.
        $mediaIds = [];
        foreach ($items as $item) {
            $mediaFile = $item->getRelationValue('mediaFile');
            if ($mediaFile instanceof MediaFile) {
                $mediaIds[] = (int) $mediaFile->id;
            }
        }

        $deleted = 0;
        $protected = 0;

        DB::transaction(function () use ($items, $mediaIds, &$deleted, &$protected): void {
            // Batch usage resolution INSIDE the deletion transaction: one
            // query per reference source for all unique backing-file ids
            // instead of two per item (audit follow-up). Files on the
            // deletion path are re-verified individually under the media row
            // lock below, so this snapshot only feeds the protection
            // fast-path.
            $usedIds = $this->usageResolver->usedMediaFileIds($mediaIds);

            $handledMedia = [];

            foreach ($items as $item) {
                $mediaFile = $item->mediaFile;

                // Remove the trashed item first so it no longer counts as a
                // gallery link when deciding the backing file's fate.
                $item->forceDelete();
                $deleted++;

                if ($mediaFile === null) {
                    continue;
                }

                $mediaId = (int) $mediaFile->id;
                if (isset($handledMedia[$mediaId])) {
                    continue;
                }
                $handledMedia[$mediaId] = true;

                // Protection fast-path from the batch snapshot (bounded N+1).
                if (isset($usedIds[$mediaId])) {
                    $protected++;

                    continue;
                }

                // Deletion path: re-verify under a row lock so a reference
                // committed after the snapshot cannot be missed (audit
                // follow-up: TOCTOU). Note: post/collection reference writes
                // do not take this lock, so the lock serializes concurrent
                // purges/destroys of the same file; the fresh locked read
                // minimizes — but cannot fully close — the race with a
                // reference write that does not coordinate on the media row
                // (writer-side locking is a deliberate follow-up).
                $locked = MediaFile::withTrashed()
                    ->whereKey($mediaId)
                    ->lockForUpdate()
                    ->first();

                if ($locked === null) {
                    // Deleted concurrently by another purge/destroy run.
                    continue;
                }

                if ($this->usageResolver->isUsed($locked)) {
                    $protected++;

                    continue;
                }

                $stillLinked = GalleryItem::query()
                    ->where('media_file_id', $mediaId)
                    ->exists(); // live rows only — soft-deleted are excluded

                if ($stillLinked) {
                    $protected++;

                    continue;
                }

                if (Storage::disk($locked->disk)->exists($locked->path)) {
                    Storage::disk($locked->disk)->delete($locked->path);
                }
                $locked->forceDelete();
            }
        });

        return ['deleted' => $deleted, 'protected' => $protected];
    }

    /**
     * Bulk soft delete (move to trash) with a 30-day expiry. Caller must
     * authorize each file beforehand.
     *
     * @param  Collection<int, MediaFile>  $files
     * @return array{deleted: int, protected: Collection<int, MediaFile>}
     */
    public function bulkDelete(Collection $files): array
    {
        $protected = $files->filter(fn (MediaFile $file) => ! $this->usageResolver->isSafeToDelete($file));
        $deletable = $files->reject(fn (MediaFile $file) => ! $this->usageResolver->isSafeToDelete($file));

        DB::transaction(function () use ($deletable): void {
            foreach ($deletable as $file) {
                if (Storage::disk($file->disk)->exists($file->path)) {
                    Storage::disk($file->disk)->delete($file->path);
                }
                // trash_expires_at must persist BEFORE delete(): once
                // soft-deleted the SoftDeletingScope hides the row and save()
                // would no-op, leaving an unreapable row (NULL expiry).
                $file->trash_expires_at = now()->addDays(30);
                $file->save();
                $file->delete();
            }
        });

        return ['deleted' => $deletable->count(), 'protected' => $protected];
    }

    /**
     * Bulk soft-delete. Caller must authorize each file beforehand.
     *
     * @param  Collection<int, MediaFile>  $authorizedFiles
     * @return array{trashed: int, protected: Collection<int, MediaFile>}
     */
    public function bulkTrash(Collection $authorizedFiles): array
    {
        $protected = $authorizedFiles->filter(fn (MediaFile $file) => $this->usageResolver->isUsed($file));
        $trashable = $authorizedFiles->reject(fn (MediaFile $file) => $this->usageResolver->isUsed($file));

        DB::transaction(function () use ($trashable): void {
            foreach ($trashable as $file) {
                $file->trash_expires_at = now()->addDays(30);
                $file->save();
                // delete() fires the deleting/deleted hooks, cascading the
                // soft delete to linked GalleryItems (parity with destroy()).
                $file->delete();
            }
        });

        return ['trashed' => $trashable->count(), 'protected' => $protected];
    }

    /**
     * Bulk restore trashed files inside a single transaction.
     *
     * @param  Collection<int, MediaFile>  $files
     */
    public function bulkRestore(Collection $files): int
    {
        $restorable = $files->filter(
            fn (MediaFile $file): bool => Storage::disk($file->disk)->exists($file->path)
        );

        DB::transaction(function () use ($restorable): void {
            foreach ($restorable as $file) {
                $file->trash_expires_at = null;
                // restore() fires the restored hook, cascading to gallery items.
                $file->restore();
            }
        });

        return $restorable->count();
    }

    /**
     * Bulk toggle is_favorite. Caller pre-filters to authorized files.
     *
     * @param  Collection<int, MediaFile>  $files
     */
    public function bulkFavorite(Collection $files, bool $isFavorite): int
    {
        MediaFile::whereIn('id', $files->pluck('id'))
            ->update(['is_favorite' => $isFavorite]);

        return $files->count();
    }

    /**
     * Bulk rename by pattern substitution or find/replace.
     *
     * @param  Collection<int, MediaFile>  $files
     * @param  array{pattern?: string, find?: string, replace?: string}  $params
     * @return array<int, array{id: int, old_name: string, new_name: string}>
     *
     * @throws RuntimeException When a generated filename is invalid.
     */
    public function bulkRename(Collection $files, string $mode, array $params): array
    {
        $replaceMaxLen = 255;
        $results = [];

        foreach ($files as $index => $file) {
            $extension = pathinfo($file->original_name, PATHINFO_EXTENSION);
            $basename = pathinfo($file->original_name, PATHINFO_FILENAME);

            if ($mode === 'pattern') {
                $newName = str_replace(
                    ['{name}', '{counter}', '{date}'],
                    [$basename, str_pad((string) ($index + 1), 3, '0', STR_PAD_LEFT), date('Y-m-d')],
                    (string) ($params['pattern'] ?? ''),
                );
            } else {
                $newName = str_replace(
                    (string) ($params['find'] ?? ''),
                    (string) ($params['replace'] ?? ''),
                    $basename,
                );
            }

            $newName = "{$newName}.{$extension}";

            // Sanitize — allow only word chars, dash, underscore, dot, space, and limited length
            if (! preg_match('/^[\w\-. ]+$/', $newName) || strlen($newName) > $replaceMaxLen) {
                throw new RuntimeException("Invalid filename generated for file {$file->id}");
            }

            $oldName = (string) $file->getOriginal('original_name');
            $file->update(['original_name' => $newName]);

            $results[] = [
                'id' => $file->id,
                'old_name' => $oldName,
                'new_name' => $newName,
            ];
        }

        return $results;
    }

    /**
     * Aggregate counts for the media library dashboard.
     *
     * @return array<string, mixed>
     */
    public function stats(): array
    {
        $stats = MediaFile::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(size) as total_size,
                COUNT(CASE WHEN mime_type LIKE 'image/%' THEN 1 END) as images,
                COUNT(CASE WHEN mime_type LIKE 'video/%' THEN 1 END) as videos,
                COUNT(CASE WHEN mime_type = 'application/pdf' THEN 1 END) as pdfs,
                COUNT(CASE WHEN mime_type NOT LIKE 'image/%' AND mime_type NOT LIKE 'video/%' AND mime_type != 'application/pdf' THEN 1 END) as documents
            ")
            ->first();

        $trashStats = MediaFile::onlyTrashed()
            ->selectRaw('
                COUNT(*) as trash_count,
                COUNT(CASE WHEN trash_expires_at <= ? THEN 1 END) as expiring_soon
            ', [now()->addDays(7)])
            ->first();

        return array_merge($stats->toArray(), $trashStats->toArray());
    }

    /**
     * Build the full usage payload for a MediaFile (posts, pages, collections,
     * total reference count, and safety flag).
     *
     * @return array{
     *     file: MediaFile,
     *     usage: array{
     *         posts: Collection<int, array{id: int, title: string, post_type: string}>,
     *         pages: Collection<int, array{id: int, title: string, post_type: 'page'}>,
     *         collections: Collection<int, array{id: int, name: string}>,
     *     },
     *     total_references: int,
     *     safe_to_delete: bool,
     * }
     */
    public function usageData(MediaFile $mediaFile): array
    {
        $mediaFile->load(['collections', 'uploader:id,name']);

        // Scope the query at the DB layer so memory scales with the number
        // of referencing posts, not the total post count. whereJsonContains
        // works on MySQL/MariaDB/Postgres but returns no rows on SQLite, so
        // the resolver falls back to a LIKE match there (tests run on SQLite).
        $posts = $this->usageResolver->referencingPosts($mediaFile->id)
            ->map(fn ($post) => ['id' => $post->id, 'title' => $post->title, 'post_type' => $post->post_type]);

        // Get pages using this file (subset of posts filtered by type)
        $pages = $posts->filter(fn (array $post) => ($post['post_type'] ?? '') === 'page');
        // The relation hands back base Model instances, so read the two
        // attributes we actually use instead of guessing at properties.
        $collections = $mediaFile->collections->map(fn (Model $col) => [
            'id' => (int) $col->getAttribute('id'),
            'name' => (string) $col->getAttribute('name'),
        ]);

        return [
            'file' => $mediaFile,
            'usage' => [
                'posts' => $posts->values(),
                'pages' => $pages->values(),
                'collections' => $collections,
            ],
            'total_references' => $this->usageResolver->totalReferences($mediaFile),
            'safe_to_delete' => $this->usageResolver->isSafeToDelete($mediaFile),
        ];
    }

    /**
     * Resolve the absolute on-disk path for a MediaFile, or null if missing.
     */
    public function downloadPath(MediaFile $mediaFile): ?string
    {
        $filePath = Storage::disk($mediaFile->disk)->path($mediaFile->path);

        return is_file($filePath) ? $filePath : null;
    }

    public function pdfFileAtPath(string $path): ?MediaFile
    {
        $mediaFile = MediaFile::query()
            ->where('path', $path)
            ->where('mime_type', 'application/pdf')
            ->first();

        return $mediaFile !== null && $this->downloadPath($mediaFile) !== null
            ? $mediaFile
            : null;
    }

    /** Cumulative uncompressed size ceiling for a single bulk ZIP export. */
    private const MAX_BULK_ZIP_BYTES = 250 * 1024 * 1024;

    /**
     * Build a ZIP archive of the supplied MediaFiles.
     *
     * @param  Collection<int, MediaFile>  $files
     * @return array{ok: bool, path?: string, message?: string, status?: int}
     */
    public function buildBulkZip(Collection $files): array
    {
        $totalBytes = 0;
        $entries = [];
        foreach ($files as $file) {
            $filePath = Storage::disk($file->disk)->path($file->path);
            if (! is_file($filePath)) {
                continue;
            }
            $size = @filesize($filePath);
            $totalBytes += is_int($size) ? $size : 0;
            if ($totalBytes > self::MAX_BULK_ZIP_BYTES) {
                return ['ok' => false, 'message' => 'Selected files exceed the maximum bulk download size limit (250 MB).', 'status' => 422];
            }
            $entries[] = [$filePath, SafeFilename::normalize($file->original_name)];
        }

        if ($entries === []) {
            return ['ok' => false, 'message' => 'Selected files are missing from storage.', 'status' => 404];
        }

        $tempDir = storage_path('app/temp');
        if (! is_dir($tempDir) && ! @mkdir($tempDir, 0o775, true) && ! is_dir($tempDir)) {
            return ['ok' => false, 'message' => 'Unable to create temp directory for bulk download.', 'status' => 500];
        }

        $zip = new ZipArchive;
        $zipPath = $tempDir.'/bulk-download-'.time().'-'.bin2hex(random_bytes(4)).'.zip';

        if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            return ['ok' => false, 'message' => 'Unable to create zip archive.', 'status' => 500];
        }

        foreach ($entries as [$filePath, $entryName]) {
            $zip->addFile($filePath, $entryName);
        }
        $zip->close();

        return ['ok' => true, 'path' => $zipPath];
    }
}
