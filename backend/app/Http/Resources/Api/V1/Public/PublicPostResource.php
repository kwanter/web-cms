<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for Post. Explicit key list — removing a key breaks
 * the frontend (cms-mappers.ts / cms-types.ts).
 *
 * Shape pinned by tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php
 * and PublicPostContractTest.php.
 *
 * @mixin Post
 */
class PublicPostResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'author_id' => $this->author_id,
            'title' => $this->title,
            'slug' => $this->slug,
            'excerpt' => $this->excerpt,
            'content' => $this->content,
            'featured_image_path' => $this->featured_image_path,
            'video_url' => $this->video_url,
            'post_type' => $this->post_type,
            'type_category' => $this->type_category,
            'status' => $this->status,
            'pdf_viewer_enabled' => $this->pdf_viewer_enabled,
            'seo_title' => $this->seo_title,
            'seo_description' => $this->seo_description,
            'published_at' => $this->published_at,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'deleted_at' => $this->deleted_at,
            'author' => PublicUserResource::make($this->whenLoaded('author')),
            'media' => PublicPostMediaResource::collection($this->whenLoaded('media')),
            'categories' => $this->whenLoaded('categories', fn () => $this->categories->pluck('name')),
            'tags' => $this->whenLoaded('tags', fn () => $this->tags->pluck('name')),
        ];
    }
}
