<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Concerns\BuildsPaginationEnvelope;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\CaseStatisticResource;
use App\Models\CaseStatistic;
use App\Services\Cache\PublicCacheInvalidator;
use App\Services\Integrations\SippSyncService;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class CaseStatisticController extends Controller
{
    use BuildsPaginationEnvelope;

    public function index(Request $request): JsonResponse
    {
        $query = CaseStatistic::query()
            ->orderByDesc('period')
            ->orderBy('classification');

        // Generic search parameter
        if ($request->filled('search')) {
            $search = LikePattern::contains((string) $request->input('search'));
            $query->where(function ($q) use ($search): void {
                $q->where('period', 'like', $search)
                    ->orWhere('case_type', 'like', $search)
                    ->orWhere('classification', 'like', $search);
            });
        }

        // Specific filters
        if ($request->filled('period')) {
            $query->where('period', $request->input('period'));
        }

        if ($request->filled('case_type')) {
            $query->where('case_type', $request->input('case_type'));
        }

        $paginated = $query->paginate((int) $request->input('per_page', 15));

        return response()->json([
            'data' => CaseStatisticResource::collection($paginated->items()),
            ...$this->buildPaginationEnvelope($paginated),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'period' => ['required', 'string', 'max:255'],
            'case_type' => ['required', 'string', 'max:255'],
            'classification' => ['required', 'string', 'max:255'],
            'sisa_bulan_lalu' => ['sometimes', 'integer', 'min:0'],
            'perkara_masuk' => ['sometimes', 'integer', 'min:0'],
            'putus' => ['sometimes', 'integer', 'min:0'],
            'minutasi' => ['sometimes', 'integer', 'min:0'],
            'belum_minutasi' => ['sometimes', 'integer', 'min:0'],
            'sisa' => ['sometimes', 'integer', 'min:0'],
        ]);

        $caseStatistic = CaseStatistic::query()->create($validated);

        return response()->json(['data' => $caseStatistic], 201);
    }

    /**
     * Sync statistics from SIPP for a given month/year.
     * Uses upsert — existing records are updated, not duplicated.
     */
    public function sync(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'month' => ['required', 'string', 'size:2'],
            'year' => ['required', 'string', 'digits:4'],
        ]);

        $synced = app(SippSyncService::class)->syncStatistics(
            $validated['month'],
            $validated['year'],
        );

        $period = "{$validated['year']}-{$validated['month']}";

        // Bust public caches so new stats appear immediately.
        app(PublicCacheInvalidator::class)->invalidate();

        return response()->json([
            'synced' => $synced,
            'period' => $period,
        ]);
    }

    public function show(CaseStatistic $caseStatistic): JsonResponse
    {
        return response()->json(['data' => $caseStatistic]);
    }

    public function update(Request $request, CaseStatistic $caseStatistic): JsonResponse
    {
        $validated = $request->validate([
            'period' => ['sometimes', 'required', 'string', 'max:255'],
            'case_type' => ['sometimes', 'required', 'string', 'max:255'],
            'classification' => ['sometimes', 'required', 'string', 'max:255'],
            'sisa_bulan_lalu' => ['sometimes', 'integer', 'min:0'],
            'perkara_masuk' => ['sometimes', 'integer', 'min:0'],
            'putus' => ['sometimes', 'integer', 'min:0'],
            'minutasi' => ['sometimes', 'integer', 'min:0'],
            'belum_minutasi' => ['sometimes', 'integer', 'min:0'],
            'sisa' => ['sometimes', 'integer', 'min:0'],
        ]);

        $caseStatistic->update($validated);

        return response()->json(['data' => $caseStatistic]);
    }

    public function destroy(CaseStatistic $caseStatistic): Response
    {
        $caseStatistic->delete();

        return response()->noContent();
    }
}
