<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicCaseStatisticResource;
use App\Models\CaseStatistic;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CaseStatisticController extends Controller
{
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $statistics = CaseStatistic::query()
            ->forFilters(
                $request->string('period')->value() ?: null,
                $request->string('case_type')->value() ?: null,
            )
            ->get();

        // Typed envelope: {data: [...]} — Scramble can introspect the
        // collection, closing the unknown[] spec gap (audit P3 follow-up).
        return PublicCaseStatisticResource::collection($statistics);
    }
}
