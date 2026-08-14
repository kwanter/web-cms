<?php

namespace App\Console\Commands;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Services\Media\MediaFileService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

class PurgeExpiredTrash extends Command
{
    protected $signature = 'media:purge-expired-trash';

    protected $description = 'Permanently delete expired trashed media files';

    public function handle(MediaFileService $mediaFileService): int
    {
        $expired = MediaFile::onlyTrashed()
            ->where('trash_expires_at', '<', now())
            ->get();

        if ($expired->isEmpty()) {
            $this->info('No expired trashed files to purge.');

            return self::SUCCESS;
        }

        $count = 0;
        foreach ($expired as $file) {
            if (Storage::disk($file->disk)->exists($file->path)) {
                Storage::disk($file->disk)->delete($file->path);
            }
            $file->forceDelete();
            $count++;
        }

        $this->info("Purged {$count} expired trashed file(s).");

        // Also purge expired gallery items
        $expiredGallery = GalleryItem::onlyTrashed()
            ->where('trash_expires_at', '<', now())
            ->get();

        foreach ($expiredGallery as $item) {
            // Destroy the backing MediaFile too (matches GalleryController::emptyTrash),
            // otherwise forceDelete leaves an orphaned active MediaFile behind.
            if ($item->mediaFile !== null) {
                $mediaFileService->destroy($item->mediaFile);
            }
            $item->forceDelete();
        }

        if ($expiredGallery->isNotEmpty()) {
            $this->info('Purged '.$expiredGallery->count().' expired trashed gallery item(s).');
        }

        return self::SUCCESS;
    }
}
