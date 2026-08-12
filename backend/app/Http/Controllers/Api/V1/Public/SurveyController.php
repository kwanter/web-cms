<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicSurveyResource;
use App\Models\Survey;
use Illuminate\Http\JsonResponse;

class SurveyController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $grouped = Survey::query()
            ->latestByType()
            ->get()
            ->groupBy('survey_type')
            ->map(fn ($group) => PublicSurveyResource::make($group->first())->resolve());

        return response()->json($grouped);
    }
}
