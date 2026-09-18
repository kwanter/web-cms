<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\PostMedia;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for PostMedia (media embedded on posts).
 *
 * TICKET-01 (plan-architecture-remediation-2026-09-18): trimmed to the fields
 * the public frontend actually consumes (see frontend cms-types.ts ApiPostMedia:
 * title, file_path, embed_url, caption, media_type, mime_type). Internal columns
 * (post_id, disk, is_active, sort_order, sync_to_gallery, metadata, size,
 * original_name, timestamps) are NOT exposed on the public wire. Keeping the
 * whitelist tight is the fail-closed default: a new internal column added to the
 * PostMedia model is never public unless explicitly added here.
 *
 * Shape pinned by tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php
 * and PublicPostContractTest.php.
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
            'media_type' => $this->media_type,
            'file_path' => $this->file_path,
            'title' => $this->title,
            'mime_type' => $this->mime_type,
            'caption' => $this->caption,
            'alt_text' => $this->alt_text,
            'embed_url' => $this->embed_url,
        ];
    }
}
