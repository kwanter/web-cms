<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\PostMedia;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for PostMedia (media embedded on posts).
 *
 * @mixin PostMedia
 */
class PublicPostMediaResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'post_id' => $this->post_id,
            'media_type' => $this->media_type,
            'file_path' => $this->file_path,
            'original_name' => $this->original_name,
            'title' => $this->title,
            'disk' => $this->disk,
            'mime_type' => $this->mime_type,
            'size' => $this->size,
            'caption' => $this->caption,
            'alt_text' => $this->alt_text,
            'is_active' => (bool) $this->is_active,
            'sort_order' => $this->sort_order,
            'sync_to_gallery' => (bool) $this->sync_to_gallery,
            'metadata' => $this->metadata,
            'embed_url' => $this->embed_url,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
