<?php

namespace App\Http\Resources\Api\V1\Admin;

use App\Models\YoutubeItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin YoutubeItem
 */
class YoutubeItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'video_id' => $this->video_id,
            'source_name' => $this->source_name,
            'title' => $this->title,
            'watch_url' => $this->watch_url,
            'thumbnail_url' => $this->thumbnail_url,
            'summary' => $this->summary,
            'published_at' => $this->published_at?->toISOString(),
            'is_active' => (bool) $this->is_active,
        ];
    }
}
