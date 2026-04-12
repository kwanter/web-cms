<?php

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PostMediaResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'file_path' => $this->file_path,
            'disk' => $this->disk,
            'embed_url' => $this->embed_url,
            'caption' => $this->caption,
            'alt_text' => $this->alt_text,
            'media_type' => $this->media_type,
            'mime_type' => $this->mime_type,
            'size' => $this->size,
            'sort_order' => $this->sort_order,
            'sync_to_gallery' => $this->sync_to_gallery,
        ];
    }
}