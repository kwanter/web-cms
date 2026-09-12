<?php

namespace App\Http\Resources\Api\V1\Public;

use App\Models\Survey;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public-API wire shape for Survey.
 *
 * @mixin Survey
 */
class PublicSurveyResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'survey_type' => $this->survey_type,
            'period' => $this->period,
            'score' => $this->score,
            'max_score' => $this->max_score,
            'link_detail' => $this->link_detail,
            'summary' => $this->summary,
            'respondents_total' => $this->respondents_total,
            'respondents_male' => $this->respondents_male,
            'respondents_female' => $this->respondents_female,
            'education' => $this->education,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
