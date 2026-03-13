<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\CaseStatistic;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseStatisticController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        return response()->json(
            CaseStatistic::query()
                ->forFilters(
                    $request->string('period')->value() ?: null,
                    $request->string('case_type')->value() ?: null,
                )
                ->get()
        );
    }
}
