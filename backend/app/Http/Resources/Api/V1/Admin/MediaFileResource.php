<?php

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MediaFileResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'filename' => $this->filename,
            'original_name' => $this->original_name,
            'mime_type' => $this->mime_type,
            'size' => $this->size,
            'formatted_size' => $this->formatted_size,
            'disk' => $this->disk,
            'path' => $this->path,
            'url' => $this->url,
            'is_image' => $this->is_image,
            'is_pdf' => $this->is_pdf,
            'is_video' => $this->is_video,
            'alt_text' => $this->alt_text,
            'description' => $this->description,
            'uploaded_by' => $this->uploaded_by,
            'is_favorite' => $this->is_favorite,
            'uploader' => new UserResource($this->whenLoaded('uploader')),
            'collections' => CollectionResource::collection($this->whenLoaded('collections')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'deleted_at' => $this->when($this->deleted_at, $this->deleted_at?->toIso8601String()),
        ];
    }
}
