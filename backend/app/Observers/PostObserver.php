<?php

namespace App\Observers;

use App\Actions\SyncPostGalleryAction;
use App\Models\Post;
use App\Services\Cache\PublicCacheInvalidator;
use App\Support\AuditLogger;
use Illuminate\Database\Eloquent\SoftDeletingScope;

class PostObserver
{
    private function invalidateCache(): void
    {
        app(PublicCacheInvalidator::class)->invalidate();
    }

    public function created(Post $post): void
    {
        $this->invalidateCache();
        AuditLogger::log('create', 'posts', $post, $post->getAttributes());
        app(SyncPostGalleryAction::class)->execute($post);
    }

    public function updated(Post $post): void
    {
        $this->invalidateCache();

        if ($post->wasChanged('deleted_at')) {
            // Soft-restore() fires `updated` before `restored`; the restored
            // hook owns the audit + gallery cascade for that path. Running the
            // sync here would hard-purge the items deleted() just soft-deleted.
            return;
        }

        AuditLogger::log('update', 'posts', $post, $post->getChanges());
        app(SyncPostGalleryAction::class)->execute($post);
    }

    public function deleted(Post $post): void
    {
        $this->invalidateCache();
        AuditLogger::log('delete', 'posts', $post);
        // Mass soft-delete keeps observer hooks off the hot path; the 30-day
        // TTL matches MediaTrashAction::trash() so PurgeExpiredTrash reaps them.
        $post->galleryItems()->update([
            'deleted_at' => now(),
            'trash_expires_at' => now()->addDays(30),
        ]);
    }

    public function restored(Post $post): void
    {
        $this->invalidateCache();
        AuditLogger::log('restore', 'posts', $post);
        // Re-cascade to gallery items soft-deleted with the post; items
        // trashed independently are resurrected too (parity with
        // MediaFile::restored) — admins can re-trash them.
        // withoutGlobalScope instead of withTrashed(): the macro is added at
        // runtime by SoftDeletingScope and invisible to static analysis.
        $post->galleryItems()
            ->withoutGlobalScope(SoftDeletingScope::class)
            ->update([
                'deleted_at' => null,
                'trash_expires_at' => null,
            ]);
    }
}
