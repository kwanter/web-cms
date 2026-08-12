<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicCaseStatisticResource;
use App\Models\CaseStatistic;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseStatisticController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $statistics = CaseStatistic::query()
            ->forFilters(
                $request->string('period')->value() ?: null,
                $request->string('case_type')->value() ?: null,
            )
            ->get();

        // Keep bare-array shape (existing wire contract).
        return response()->json(PublicCaseStatisticResource::collection($statistics)->resolve());
    }
}
