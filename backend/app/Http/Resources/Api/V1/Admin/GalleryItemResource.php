<?php

declare(strict_types=1);

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GalleryItemResource extends JsonResource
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
            'video_category' => $this->resource->video_category,
            'file_path' => $this->file_path,
            'disk' => $this->disk,
            'thumbnail_path' => $this->thumbnail_path,
            'embed_url' => $this->embed_url,
            'source_post_id' => $this->source_post_id,
            'is_featured' => $this->is_featured,
            'is_active' => $this->is_active,
            'published_at' => $this->published_at,
            'sort_order' => $this->sort_order,
            'media_file_id' => $this->media_file_id,
            'url' => $this->url,
            'mime_type' => $this->mime_type,
            'size' => $this->size,
            'deleted_at' => $this->deleted_at,
            'trash_expires_at' => $this->trash_expires_at,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
