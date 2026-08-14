<?php

declare(strict_types=1);

namespace App\Services\Media;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Support\LikePattern;
use App\Support\Media\MediaUsageResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;
use ZipArchive;

/**
 * Encapsulates all MediaFile business logic: disk operations, DB transactions,
 * gallery sync, trash lifecycle, and bulk operations. Controllers stay thin
 * HTTP adapters that validate, authorize, delegate here, and shape responses.
 */
class MediaFileService
{
    public function __construct(private readonly MediaUsageResolver $usageResolver) {}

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
     * Persist an uploaded file to disk and create the MediaFile record.
     * Optionally mirrors it into the gallery inside the same transaction.
     *
     * @param  array{alt_text?: ?string, description?: ?string, sync_to_gallery?: bool, gallery_title?: ?string}  $meta
     */
    public function store(UploadedFile $file, array $meta, int $userId, ?string $directory = null): MediaFile
    {
        // Uploads must always land on the web-served 'public' disk (which
        // respects PUBLIC_DISK_ROOT). Reading config('filesystems.default')
        // here silently writes to 'local' when FILESYSTEM_DISK is unset and
        // the returned /storage/{path} URL 404s on cPanel.
        $disk = 'public';
        $directory ??= 'media/'.Str::random(8).'/'.date('Y/m');
        $syncToGallery = (bool) ($meta['sync_to_gallery'] ?? false);

        // Store inside the transaction so a MediaFile::create failure
        // triggers rollback AND cleans the now-orphaned file from disk.
        $path = null;
        try {
            return DB::transaction(function () use ($file, $meta, $userId, $syncToGallery, $disk, $directory, &$path): MediaFile {
                $path = $file->store($directory, $disk);

                $mediaFile = MediaFile::create([
                    'filename' => basename($path),
                    'original_name' => $file->getClientOriginalName(),
                    'mime_type' => $file->getMimeType(),
                    'size' => $file->getSize(),
                    'disk' => $disk,
                    'path' => $path,
                    'uploaded_by' => $userId,
                    'alt_text' => $meta['alt_text'] ?? null,
                    'description' => $meta['description'] ?? null,
                ]);

                if ($syncToGallery) {
                    $mimeType = $file->getMimeType();
                    $mediaType = str_starts_with($mimeType, 'video/') ? 'video_upload' : 'image';
                    $galleryTitle = $meta['gallery_title'] ?: $file->getClientOriginalName();

                    GalleryItem::create([
                        'title' => $galleryTitle,
                        'media_type' => $mediaType,
                        'is_active' => true,
                        'is_featured' => false,
                        'published_at' => now(),
                        'sort_order' => 0,
                        'media_file_id' => $mediaFile->id,
                    ]);
                }

                return $mediaFile->load('uploader:id,name');
            });
        } catch (Throwable $e) {
            if ($path !== null && Storage::disk($disk)->exists($path)) {
                Storage::disk($disk)->delete($path);
            }
            throw $e;
        }
    }

    /**
     * Swap the on-disk file backing a MediaFile, then update the DB record.
     * The original file is deleted only after the new path is committed.
     */
    public function replace(MediaFile $mediaFile, UploadedFile $file, bool $keepMetadata): MediaFile
    {
        $disk = $mediaFile->disk;
        $directory = 'media/'.date('Y/m');

        $updateData = [
            'size' => $file->getSize(),
            'mime_type' => $file->getMimeType(),
        ];

        if (! $keepMetadata) {
            $updateData['alt_text'] = null;
            $updateData['description'] = null;
        }

        // Use getOriginal('path') so the delete targets the persisted value,
        // not an in-memory attribute that may already be the new path.
        // See laravel-review-anti-slop-bugs.md pattern #2.
        DB::transaction(function () use ($mediaFile, $file, $disk, $directory, $updateData): void {
            $newPath = $file->store($directory, $disk);
            $oldPath = $mediaFile->getOriginal('path');

            $updateData['path'] = $newPath;
            $mediaFile->update($updateData);

            if ($oldPath && $oldPath !== $newPath) {
                Storage::disk($disk)->delete($oldPath);
            }
        });

        return $mediaFile->fresh()->load('uploader:id,name');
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
     * Permanently remove the file from disk and soft-delete the record.
     * Caller is responsible for the usage safety check.
     */
    public function destroy(MediaFile $mediaFile): void
    {
        DB::transaction(function () use ($mediaFile): void {
            if (Storage::disk($mediaFile->disk)->exists($mediaFile->path)) {
                Storage::disk($mediaFile->disk)->delete($mediaFile->path);
            }
            $mediaFile->delete();
        });
    }

    /**
     * Soft-delete (move to trash) with a 30-day expiration window.
     */
    public function trash(MediaFile $mediaFile): MediaFile
    {
        DB::transaction(function () use ($mediaFile): void {
            // trash_expires_at must persist BEFORE delete(): once soft-deleted
            // the SoftDeletingScope hides the row and save() would no-op.
            $mediaFile->trash_expires_at = now()->addDays(30);
            $mediaFile->save();
            // delete() fires the deleting/deleted hooks, cascading the
            // soft delete to linked GalleryItems (parity with destroy()).
            $mediaFile->delete();
        });

        return $mediaFile->fresh();
    }

    /**
     * Restore a trashed MediaFile.
     */
    public function restore(MediaFile $mediaFile): MediaFile
    {
        DB::transaction(function () use ($mediaFile): void {
            $mediaFile->trash_expires_at = null;
            // restore() fires the restored hook, cascading to gallery items.
            $mediaFile->restore();
        });

        return $mediaFile->fresh()->load('uploader:id,name');
    }

    /**
     * Permanently delete all expired trashed files (skipping any still in use).
     *
     * @return array{deleted: int, protected: Collection<int, MediaFile>}
     */
    public function emptyTrash(): array
    {
        $expiredFiles = MediaFile::onlyTrashed()
            ->where('trash_expires_at', '<', now())
            ->get();

        $protected = $expiredFiles->filter(fn (MediaFile $file) => $this->usageResolver->isUsed($file));
        $deletable = $expiredFiles->reject(fn (MediaFile $file) => $this->usageResolver->isUsed($file));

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
     * Bulk permanent delete. Caller must authorize each file beforehand.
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
        DB::transaction(function () use ($files): void {
            foreach ($files as $file) {
                $file->trash_expires_at = null;
                // restore() fires the restored hook, cascading to gallery items.
                $file->restore();
            }
        });

        return $files->count();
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
     * @return array{file: MediaFile, usage: array{posts: Collection, pages: Collection, collections: Collection}, total_references: int, safe_to_delete: bool}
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
        $collections = $mediaFile->collections->map(fn ($col) => ['id' => $col->id, 'name' => $col->name]);

        return [
            'file' => $mediaFile,
            'usage' => [
                'posts' => $posts->values(),
                'pages' => $pages->values(),
                'collections' => $collections,
            ],
            'total_references' => $posts->count() + $collections->count(),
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

    /**
     * Build a ZIP archive of the supplied MediaFiles.
     *
     * @param  Collection<int, MediaFile>  $files
     * @return array{ok: bool, path?: string, message?: string, status?: int}
     */
    public function buildBulkZip(Collection $files): array
    {
        $tempDir = storage_path('app/temp');
        if (! is_dir($tempDir) && ! @mkdir($tempDir, 0o775, true) && ! is_dir($tempDir)) {
            return ['ok' => false, 'message' => 'Unable to create temp directory for bulk download.', 'status' => 500];
        }

        $zip = new ZipArchive;
        $zipPath = $tempDir.'/bulk-download-'.time().'-'.bin2hex(random_bytes(4)).'.zip';

        if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            return ['ok' => false, 'message' => 'Unable to create zip archive.', 'status' => 500];
        }

        $added = 0;
        foreach ($files as $file) {
            $filePath = Storage::disk($file->disk)->path($file->path);
            if (file_exists($filePath)) {
                $zip->addFile($filePath, $file->original_name);
                $added++;
            }
        }
        $zip->close();

        if ($added === 0) {
            // No physical files on disk; remove the empty zip and surface a
            // clear error instead of downloading a 22-byte empty archive.
            @unlink($zipPath);

            return ['ok' => false, 'message' => 'Selected files are missing from storage.', 'status' => 404];
        }

        return ['ok' => true, 'path' => $zipPath];
    }
}
