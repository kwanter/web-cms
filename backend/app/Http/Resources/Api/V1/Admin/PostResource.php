<?php

namespace App\Http\Resources\Api\V1\Admin;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Post
 */
class PostResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'excerpt' => $this->excerpt,
            'content' => $this->content,
            'post_type' => $this->post_type,
            'type_category' => $this->type_category,
            'status' => $this->status,
            'author_id' => $this->author_id,
            'author' => $this->whenLoaded('author', fn () => [
                'id' => $this->author->id,
                'name' => $this->author->name,
            ]),
            'featured_image_path' => $this->featured_image_path,
            'featured_image_disk' => $this->featured_image_disk,
            'video_url' => $this->video_url,
            'sync_to_gallery' => $this->sync_to_gallery,
            'is_featured' => $this->is_featured,
            'pdf_viewer_enabled' => $this->pdf_viewer_enabled,
            'seo_title' => $this->seo_title,
            'seo_description' => $this->seo_description,
            'published_at' => $this->published_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
            'media' => $this->whenLoaded(
                'media',
                fn () => PostMediaResource::collection($this->media)->resolve(),
            ),
            'categories' => $this->whenLoaded('categories', fn () => $this->categories->pluck('name')),
            'tags' => $this->whenLoaded('tags', fn () => $this->tags->pluck('name')),
        ];
    }
}
