<?php

declare(strict_types=1);

namespace App\Services\Media\Actions;

use App\Models\MediaFile;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Round-10 PR2: swap the on-disk file backing a MediaFile inside one
 * transaction (extracted verbatim from the former MediaFileService::replace).
 * The original file is deleted only after the new path is committed.
 */
class MediaReplaceAction
{
    public function execute(MediaFile $mediaFile, UploadedFile $file, bool $keepMetadata): MediaFile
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
}
