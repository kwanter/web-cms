<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\GalleryItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for GalleryItem.
 *
 * TICKET-01 (plan-architecture-remediation-2026-09-18): trimmed to the fields
 * the public frontend actually consumes (see frontend cms-types.ts
 * ApiGalleryItem: title, file_path, thumbnail_path, embed_url, media_type).
 * Internal columns previously leaked through — disk, source_post_id,
 * media_file_id, is_active, sort_order, deleted_at, trash_expires_at,
 * timestamps — are NOT exposed on the public wire. The earlier "preserving the
 * existing raw shape" note is retired: the whitelist is now the fail-closed
 * contract, not a mirror of the model's soft-delete columns.
 *
 * Shape pinned by tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php.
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
        // The public gallery query must eager-load mediaFile to avoid one URL
        // lookup query per item while resolving the public file URL.
        return [
            'title' => $this->title,
            'media_type' => $this->media_type,
            'file_path' => $this->file_path,
            'file_url' => $this->url,
            'thumbnail_path' => $this->thumbnail_path,
            'embed_url' => $this->embed_url,
            'is_featured' => (bool) $this->is_featured,
            'published_at' => $this->published_at,
        ];
    }
}
