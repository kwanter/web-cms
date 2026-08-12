<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\Application;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for Application.
 *
 * @mixin Application
 */
class PublicApplicationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'url_link' => $this->url_link,
            'icon_path' => $this->icon_path,
            'banner_path' => $this->banner_path,
            'disk' => $this->disk,
            'category' => $this->category,
            'location' => $this->location,
            'sort_order' => $this->sort_order,
            'is_active' => (bool) $this->is_active,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
