<?php

declare(strict_types=1);

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SippScheduleResource extends JsonResource
{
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
            'is_active' => (bool) $this->is_active,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
