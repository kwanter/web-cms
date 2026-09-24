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
use RuntimeException;
use Throwable;

/**
 * Single-purpose upload action owning the upload transaction boundary.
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
        // Validated PDFs must not put bytes under the web-served public root.
        // Content decides: sniffed MIME or a %PDF- magic prefix (fail-closed,
        // matching MediaReplaceAction) — the client-declared name/mime never does.
        // Read only the signature prefix: full uploads can be tens of MB.
        $stream = @fopen($file->getPathname(), 'rb');
        $prefix = '';

        if ($stream !== false) {
            try {
                $prefix = (string) fread($stream, 5);
            } finally {
                fclose($stream);
            }
        }

        $looksPdf = $file->getMimeType() === 'application/pdf'
            || str_starts_with($prefix, '%PDF-');
        $disk = $looksPdf ? 'local' : 'public';
        $directory ??= 'media/'.Str::random(8).'/'.date('Y/m');
        $syncToGallery = (bool) ($meta['sync_to_gallery'] ?? false);

        // Store inside the transaction so a MediaFile::create failure
        // triggers rollback AND cleans the now-orphaned file from disk.
        $path = null;
        try {
            return DB::transaction(function () use ($file, $meta, $userId, $syncToGallery, $disk, $directory, &$path): MediaFile {
                if ($disk === 'local') {
                    $candidate = $file->hashName($directory);
                    for ($attempt = 0; $attempt < 5; $attempt++) {
                        if (! Storage::disk('public')->exists($candidate)
                            && ! Storage::disk('local')->exists($candidate)) {
                            break;
                        }

                        $candidate = $directory.'/'.Str::random(40).'.'.$file->extension();
                    }

                    if (Storage::disk('public')->exists($candidate)
                        || Storage::disk('local')->exists($candidate)) {
                        throw new RuntimeException('Unable to allocate a safe PDF path.');
                    }

                    $path = $file->storeAs($directory, basename($candidate), $disk);
                } else {
                    $path = $file->store($directory, $disk);
                }

                if ($path === false) {
                    throw new RuntimeException('Unable to store uploaded media.');
                }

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
