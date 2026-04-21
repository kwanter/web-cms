<?php

namespace App\Actions;

use App\Models\GalleryItem;
use App\Models\Post;

class SyncPostGalleryAction
{
    public function execute(Post $post): void
    {
        if ($post->post_type !== 'post' || $post->status !== 'published') {
            GalleryItem::query()->where('source_post_id', $post->id)->delete();

            return;
        }

        $syncedIds = [];

        foreach ($post->media()->where('sync_to_gallery', true)->whereIn('media_type', ['image', 'video_embed', 'video_upload'])->get() as $item) {
            $galleryItem = GalleryItem::query()->updateOrCreate(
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
                    'disk' => $item->disk ?? 'public',
                    'thumbnail_path' => $post->featured_image_path,
                    'published_at' => $post->published_at,
                    'sort_order' => $item->sort_order,
                    'is_active' => true,
                ]
            );

            $syncedIds[] = $galleryItem->id;
        }

        // Delete gallery items for media that are no longer synced
        GalleryItem::query()
            ->where('source_post_id', $post->id)
            ->whereNotIn('id', $syncedIds)
            ->delete();
    }
}
