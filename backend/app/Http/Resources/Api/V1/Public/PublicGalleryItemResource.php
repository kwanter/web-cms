<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\GalleryItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for GalleryItem.
 *
 * `deleted_at` and `trash_expires_at` are exposed by the current raw
 * serializer (Post.$hidden doesn't apply to this model, and SoftDeletes
 * auto-includes them); preserving the existing wire shape for now.
 * Task 4b intentionally does NOT rename keys — shape is pinned by snapshot.
 *
 * @mixin GalleryItem
 */
class PublicGalleryItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'media_type' => $this->media_type,
            'file_path' => $this->file_path,
            'disk' => $this->disk,
            'thumbnail_path' => $this->thumbnail_path,
            'embed_url' => $this->embed_url,
            'source_post_id' => $this->source_post_id,
            'media_file_id' => $this->media_file_id,
            'is_featured' => (bool) $this->is_featured,
            'is_active' => (bool) $this->is_active,
            'published_at' => $this->published_at,
            'sort_order' => $this->sort_order,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'deleted_at' => $this->deleted_at,
            'trash_expires_at' => $this->trash_expires_at,
        ];
    }
}
