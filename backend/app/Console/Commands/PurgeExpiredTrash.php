<?php

namespace App\Console\Commands;

use App\Models\Post;
use App\Services\Media\MediaFileService;
use Illuminate\Console\Command;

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

        // Also purge expired gallery items (same service owner as above, so the
        // still-referenced protection applies to gallery-side deletions too).
        $galleryResult = $mediaFileService->purgeGalleryTrash(onlyExpired: true);

        if ($galleryResult['deleted'] > 0) {
            $this->info("Purged {$galleryResult['deleted']} expired trashed gallery item(s).");
        }

        if ($galleryResult['protected'] > 0) {
            $this->info('Skipped '.$galleryResult['protected'].' gallery file(s) still in use.');
        }

        // Posts have no trash_expires_at column — expiry derives from deleted_at
        // using the same 30-day TTL as MediaTrashAction::trash() and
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
