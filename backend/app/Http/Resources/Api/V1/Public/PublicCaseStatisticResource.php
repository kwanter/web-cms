<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\CaseStatistic;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for CaseStatistic.
 *
 * @mixin CaseStatistic
 */
class PublicCaseStatisticResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'period' => $this->period,
            'case_type' => $this->case_type,
            'classification' => $this->classification,
            'sisa_bulan_lalu' => $this->sisa_bulan_lalu,
            'perkara_masuk' => $this->perkara_masuk,
            'putus' => $this->putus,
            'minutasi' => $this->minutasi,
            'belum_minutasi' => $this->belum_minutasi,
            'sisa' => $this->sisa,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
