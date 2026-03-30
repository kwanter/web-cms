<?php

namespace App\Observers;

use App\Models\GalleryItem;
use App\Models\Post;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\Cache;

class PostObserver
{
    public function created(Post $post): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('create', 'posts', $post, $post->getAttributes());
        $this->syncGallery($post);
    }

    public function updated(Post $post): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('update', 'posts', $post, $post->getChanges());
        $this->syncGallery($post);
    }

    public function deleted(Post $post): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('delete', 'posts', $post);
        GalleryItem::query()->where('source_post_id', $post->id)->delete();
    }

    protected function syncGallery(Post $post): void
    {
        if (! $post->sync_to_gallery || $post->post_type !== 'post' || $post->status !== 'published') {
            GalleryItem::query()->where('source_post_id', $post->id)->delete();

            return;
        }

        foreach ($post->media()->get() as $item) {
            GalleryItem::query()->updateOrCreate(
                [
                    'source_post_id' => $post->id,
                    'file_path' => $item->file_path,
                    'embed_url' => $item->embed_url,
                ],
                [
                    'title' => $item->title ?: $post->title,
                    'media_type' => match ($item->media_type) {
                        'video_embed' => 'youtube_embed',
                        'video_upload' => 'video_upload',
                        default => 'image',
                    },
                    'disk' => $item->disk,
                    'thumbnail_path' => $post->featured_image_path,
                    'published_at' => $post->published_at,
                    'sort_order' => $item->sort_order,
                    'is_active' => true,
                ]
            );
        }
    }
}
