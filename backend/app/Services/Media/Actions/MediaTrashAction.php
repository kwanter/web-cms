<?php

declare(strict_types=1);

namespace App\Services\Media\Actions;

use App\Models\MediaFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Round-10 PR3: trash lifecycle transitions (extracted verbatim from
 * the former MediaFileService::trash/restore). emptyTrash stays in the service — it
 * depends on the usage resolver, not just the model.
 */
class MediaTrashAction
{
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
     *
     * @throws ValidationException
     */
    public function restore(MediaFile $mediaFile): MediaFile
    {
        if (! Storage::disk($mediaFile->disk)->exists($mediaFile->path)) {
            throw ValidationException::withMessages([
                'media_file' => 'Cannot restore a media file whose backing file is missing from storage.',
            ]);
        }

        DB::transaction(function () use ($mediaFile): void {
            $mediaFile->trash_expires_at = null;
            // restore() fires the restored hook, cascading to gallery items.
            $mediaFile->restore();
        });

        return $mediaFile->fresh()->load('uploader:id,name');
    }
}
