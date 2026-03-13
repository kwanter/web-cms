<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Survey;
use Illuminate\Http\JsonResponse;

class SurveyController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(
            Survey::query()
                ->latestByType()
                ->get()
                ->groupBy('survey_type')
                ->map(fn ($group) => $group->first())
        );
    }
}
