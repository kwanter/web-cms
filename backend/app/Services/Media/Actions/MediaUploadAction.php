<?php

declare(strict_types=1);

namespace App\Services\Media\Actions;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Support\SafeFilename;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/**
 * Round-9 PR1: single-purpose upload action owning the ONE transaction
 * boundary (extracted from the former MediaFileService::store, behavior identical).
 *
 * Persists an uploaded file to disk and creates the MediaFile record,
 * optionally mirroring it into the gallery inside the same transaction.
 * On failure the stored file is removed so no orphan survives a rollback.
 */
class MediaUploadAction
{
    /**
     * @param  array{alt_text?: ?string, description?: ?string, sync_to_gallery?: bool, gallery_title?: ?string}  $meta
     */
    public function execute(UploadedFile $file, array $meta, int $userId, ?string $directory = null): MediaFile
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
                    'original_name' => SafeFilename::normalize($file->getClientOriginalName()),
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
}
