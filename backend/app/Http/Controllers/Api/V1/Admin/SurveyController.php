<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Concerns\BuildsPaginationEnvelope;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\SurveyResource;
use App\Models\Survey;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class SurveyController extends Controller
{
    use BuildsPaginationEnvelope;

    public function index(Request $request): JsonResponse
    {
        $query = Survey::query()->orderByDesc('period');

        // Generic search parameter
        if ($request->filled('search')) {
            $search = LikePattern::contains((string) $request->input('search'));
            $query->where(function ($q) use ($search): void {
                $q->where('survey_type', 'like', $search)
                    ->orWhere('period', 'like', $search);
            });
        }

        // Specific filters
        if ($request->filled('survey_type')) {
            $query->where('survey_type', $request->input('survey_type'));
        }

        $paginated = $query->paginate(15);

        return response()->json([
            'data' => SurveyResource::collection($paginated->items()),
            ...$this->buildPaginationEnvelope($paginated),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'survey_type' => ['required', 'string', 'max:255', Rule::in(['skm', 'ipk', 'spkp'])],
            'period' => ['required', 'string', 'max:255'],
            'score' => ['required', 'numeric'],
            'link_detail' => ['nullable', 'string', 'max:2048'],
            'summary' => ['nullable', 'string'],
        ]);

        $survey = Survey::query()->create($validated);

        return response()->json(['data' => new SurveyResource($survey)], 201);
    }

    public function show(Survey $survey): JsonResponse
    {
        return response()->json(['data' => new SurveyResource($survey)]);
    }

    public function update(Request $request, Survey $survey): JsonResponse
    {
        $validated = $request->validate([
            'survey_type' => ['sometimes', 'required', 'string', 'max:255', Rule::in(['skm', 'ipk', 'spkp'])],
            'period' => ['sometimes', 'required', 'string', 'max:255'],
            'score' => ['sometimes', 'required', 'numeric'],
            'link_detail' => ['nullable', 'string', 'max:2048'],
            'summary' => ['nullable', 'string'],
        ]);

        $survey->update($validated);

        return response()->json(['data' => new SurveyResource($survey)]);
    }

    public function destroy(Survey $survey): Response
    {
        $survey->delete();

        return response()->noContent();
    }
}
