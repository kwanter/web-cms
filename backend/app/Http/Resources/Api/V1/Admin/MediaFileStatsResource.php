<?php

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * @property-read Collection $resource
 *
 * @phpstan-property-read Collection<string, int|string|null> $resource
 */
final class MediaFileStatsResource extends JsonResource
{
    /**
     * This endpoint has always returned the bare stats object (no `data`
     * envelope); the admin SPA consumes it directly. Keep the wire unchanged
     * while letting Scramble derive a typed schema from this resource.
     *
     * @var string|null
     */
    public static $wrap = null;

    /**
     * @return array{total:int,total_size:int|null,images:int,videos:int,pdfs:int,documents:int,trash_count:int,expiring_soon:int}
     */
    public function toArray(Request $request): array
    {
        return [
            'total' => (int) $this->resource['total'],
            'total_size' => $this->resource['total_size'] !== null ? (int) $this->resource['total_size'] : null,
            'images' => (int) $this->resource['images'],
            'videos' => (int) $this->resource['videos'],
            'pdfs' => (int) $this->resource['pdfs'],
            'documents' => (int) $this->resource['documents'],
            'trash_count' => (int) $this->resource['trash_count'],
            'expiring_soon' => (int) $this->resource['expiring_soon'],
        ];
    }
}
