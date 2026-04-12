<?php

namespace App\Observers;

use App\Actions\SyncPostGalleryAction;
use App\Models\Post;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\Cache;

class PostObserver
{
    public function created(Post $post): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('create', 'posts', $post, $post->getAttributes());
        app(SyncPostGalleryAction::class)->execute($post);
    }

    public function updated(Post $post): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('update', 'posts', $post, $post->getChanges());
        app(SyncPostGalleryAction::class)->execute($post);
    }

    public function deleted(Post $post): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('delete', 'posts', $post);
        $post->galleryItems()->delete();
    }
}
