<?php

namespace App\Http\Resources\Api\V1\Admin;

use App\Models\HomepageSlide;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin HomepageSlide */
class HomepageSlideResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'media_file_id' => $this->media_file_id,
            'image_alt' => $this->image_alt,
            'title' => $this->title,
            'description' => $this->description,
            'button_label' => $this->button_label,
            'button_url' => $this->button_url,
            'sort_order' => $this->sort_order,
            'is_active' => $this->is_active,
            'image_url' => $this->mediaFile?->url,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
