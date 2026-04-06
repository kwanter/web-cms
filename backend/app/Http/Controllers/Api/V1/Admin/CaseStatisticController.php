<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\CaseStatistic;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class CaseStatisticController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = CaseStatistic::query()
            ->orderByDesc('period')
            ->orderBy('classification');

        // Generic search parameter
        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search): void {
                $q->where('period', 'like', '%' . $search . '%')
                    ->orWhere('case_type', 'like', '%' . $search . '%')
                    ->orWhere('classification', 'like', '%' . $search . '%');
            });
        }

        // Specific filters
        if ($request->filled('period')) {
            $query->where('period', $request->input('period'));
        }

        if ($request->filled('case_type')) {
            $query->where('case_type', $request->input('case_type'));
        }

        return response()->json($query->paginate(15));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'period' => ['required', 'string', 'max:255'],
            'case_type' => ['required', 'string', 'max:255'],
            'classification' => ['required', 'string', 'max:255'],
            'count' => ['required', 'integer', 'min:0'],
        ]);

        $caseStatistic = CaseStatistic::query()->create($validated);

        return response()->json(['data' => $caseStatistic], 201);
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
            'count' => ['sometimes', 'required', 'integer', 'min:0'],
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
