<?php

declare(strict_types=1);

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MenuResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'parent_id' => $this->parent_id,
            'label' => $this->label,
            'url' => $this->url,
            'target' => $this->target,
            'menu_location' => $this->menu_location,
            'link_type' => $this->link_type,
            'route_name' => $this->route_name,
            'linked_post_id' => $this->linked_post_id,
            'sort_order' => $this->sort_order,
            'is_active' => $this->is_active,
            'children' => MenuResource::collection($this->whenLoaded('children')),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
