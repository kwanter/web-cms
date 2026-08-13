<?php

declare(strict_types=1);

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Serializes an IntegrationRun for admin consumers.
 *
 * `meta` is a TYPED object mirroring SippSyncSummary's shape (see
 * App\Services\Integrations\SippSyncSummary::toArray) — not a raw meta_json
 * blob and not Record<string, unknown>. Non-SIPP integrations (e.g. RSS,
 * sipp_stats) do not produce these keys, so meta is null when the shape does
 * not apply.
 */
class IntegrationRunResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'integration_name' => $this->integration_name,
            'source' => $this->source,
            'status' => $this->status,
            'items_synced' => $this->items_synced,
            'error_message' => $this->error_message,
            'started_at' => $this->started_at,
            'finished_at' => $this->finished_at,
            'meta' => $this->sippMeta(),
        ];
    }

    /**
     * Project meta_json into the documented SIPP aggregate shape when the run
     * is a SIPP schedule sync. Returns null for non-SIPP integrations so the
     * frontend can branch on `meta` presence rather than guessing keys.
     *
     * @return array<string, mixed>|null
     */
    private function sippMeta(): ?array
    {
        if ($this->integration_name !== 'sipp') {
            return null;
        }

        $meta = $this->meta_json ?? [];
        if (! is_array($meta)) {
            return null;
        }

        return [
            'operation' => $meta['operation'] ?? null,
            'requested_dates' => $meta['requested_dates'] ?? [],
            'successful_dates' => $meta['successful_dates'] ?? [],
            'failed_dates' => $meta['failed_dates'] ?? [],
            'warnings' => $meta['warnings'] ?? [],
            'rows_upserted' => $meta['rows_upserted'] ?? $this->items_synced ?? 0,
            'rows_deactivated' => $meta['rows_deactivated'] ?? 0,
        ];
    }
}
