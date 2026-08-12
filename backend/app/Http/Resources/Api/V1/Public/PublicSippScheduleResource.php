<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\SippSchedule;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for SippSchedule (jadwal sidang).
 *
 * @mixin SippSchedule
 */
class PublicSippScheduleResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'external_id' => $this->external_id,
            'hearing_date' => $this->hearing_date,
            'hearing_time' => $this->hearing_time,
            'case_number' => $this->case_number,
            'agenda' => $this->agenda,
            'courtroom' => $this->courtroom,
            'parties_summary' => $this->parties_summary,
            'source_url' => $this->source_url,
            'raw_payload' => $this->raw_payload,
            'is_active' => (bool) $this->is_active,
            'last_seen_at' => $this->last_seen_at,
            'deactivated_at' => $this->deactivated_at,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
