<?php

namespace App\Console\Commands;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\Post;
use App\Services\Media\MediaFileService;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\SoftDeletingScope;
use Illuminate\Support\Facades\Storage;

class PurgeExpiredTrash extends Command
{
    protected $signature = 'media:purge-expired-trash';

    protected $description = 'Permanently delete expired trashed media files';

    public function handle(MediaFileService $mediaFileService): int
    {
        // Reuse the service so still-referenced files survive (parity with
        // the admin empty-trash endpoint) instead of a raw force-delete loop.
        $result = $mediaFileService->emptyTrash();
        $this->info("Purged {$result['deleted']} expired trashed file(s).");

        if ($result['protected']->isNotEmpty()) {
            $this->info('Skipped '.$result['protected']->count().' file(s) still in use.');
        }

        // Also purge expired gallery items
        $expiredGallery = GalleryItem::onlyTrashed()
            ->where('trash_expires_at', '<', now())
            ->get();

        foreach ($expiredGallery as $item) {
            // Hard-destroy the backing MediaFile: destroy() alone soft-deletes
            // it with NULL trash_expires_at, which no purge query ever matches,
            // leaving a permanent dead row. Scope removed (not withTrashed())
            // so a media row soft-deleted by an earlier run is also reaped.
            /** @var MediaFile|null $mediaFile */
            $mediaFile = $item->mediaFile()->withoutGlobalScope(SoftDeletingScope::class)->first();
            if ($mediaFile !== null) {
                if (Storage::disk($mediaFile->disk)->exists($mediaFile->path)) {
                    Storage::disk($mediaFile->disk)->delete($mediaFile->path);
                }
                $mediaFile->forceDelete();
            }
            $item->forceDelete();
        }

        if ($expiredGallery->isNotEmpty()) {
            $this->info('Purged '.$expiredGallery->count().' expired trashed gallery item(s).');
        }

        // Posts have no trash_expires_at column — expiry derives from deleted_at
        // using the same 30-day TTL as MediaFileService::trash() and
        // PostObserver::deleted. No migration needed for a single derived value.
        $expiredPosts = Post::onlyTrashed()
            ->where('deleted_at', '<', now()->subDays(30))
            ->get();

        foreach ($expiredPosts as $post) {
            $post->forceDelete();
        }

        if ($expiredPosts->isNotEmpty()) {
            $this->info('Purged '.$expiredPosts->count().' expired trashed post(s).');
        }

        return self::SUCCESS;
    }
}
