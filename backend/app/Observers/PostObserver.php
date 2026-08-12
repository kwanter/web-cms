<?php

namespace App\Observers;

use App\Actions\SyncPostGalleryAction;
use App\Models\Post;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\Cache;

class PostObserver
{
    private function invalidateCache(): void
    {
        Cache::forget('homepage:payload');
        Cache::increment('public:cache:version');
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
        AuditLogger::log('update', 'posts', $post, $post->getChanges());
        app(SyncPostGalleryAction::class)->execute($post);
    }

    public function deleted(Post $post): void
    {
        $this->invalidateCache();
        AuditLogger::log('delete', 'posts', $post);
        $post->galleryItems()->delete();
    }
}
