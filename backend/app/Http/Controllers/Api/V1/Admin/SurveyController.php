<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\SurveyResource;
use App\Models\Survey;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SurveyController extends Controller
{
    private const EDUCATION_KEYS = [
        'tidak_sekolah', 'sd', 'smp', 'sma_smk', 'd1', 'd2', 'd3', 'd4', 's1', 's2', 's3',
    ];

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

        return SurveyResource::collection($paginated)->response();
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'survey_type' => ['required', 'string', 'max:255', Rule::in(['skm', 'ipk', 'spkp'])],
            'period' => ['required', 'string', 'max:255'],
            'score' => ['required', 'numeric'],
            'max_score' => ['nullable', 'numeric', 'min:0.01'],
            'link_detail' => ['nullable', 'string', 'max:2048'],
            'summary' => ['nullable', 'string'],
            'respondents_total' => ['nullable', 'integer', 'min:0'],
            'respondents_male' => ['nullable', 'integer', 'min:0'],
            'respondents_female' => ['nullable', 'integer', 'min:0'],
            'education' => ['nullable', 'array'],
            'education.*' => ['nullable', 'integer', 'min:0'],
        ]);

        $this->validateRespondents($validated);
        $validated['education'] = $this->normalizeEducation($validated['education'] ?? null);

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
            'max_score' => ['nullable', 'numeric', 'min:0.01'],
            'link_detail' => ['nullable', 'string', 'max:2048'],
            'summary' => ['nullable', 'string'],
            'respondents_total' => ['nullable', 'integer', 'min:0'],
            'respondents_male' => ['nullable', 'integer', 'min:0'],
            'respondents_female' => ['nullable', 'integer', 'min:0'],
            'education' => ['nullable', 'array'],
            'education.*' => ['nullable', 'integer', 'min:0'],
        ]);

        $this->validateRespondents($validated);
        if (array_key_exists('education', $validated)) {
            $validated['education'] = $this->normalizeEducation($validated['education']);
        }

        $survey->update($validated);

        return response()->json(['data' => new SurveyResource($survey)]);
    }

    public function destroy(Survey $survey): Response
    {
        $survey->delete();

        return response()->noContent();
    }

    /**
     * Drop null entries and unknown keys from the education breakdown; an
     * empty result normalizes to null so the column stays a clean signal of
     * "no education data recorded".
     *
     * @param  array<string, mixed>|null  $education
     * @return array<string, int>|null
     */
    private function normalizeEducation(?array $education): ?array
    {
        if ($education === null) {
            return null;
        }

        $filtered = [];

        foreach (self::EDUCATION_KEYS as $key) {
            if (array_key_exists($key, $education) && $education[$key] !== null) {
                $filtered[$key] = (int) $education[$key];
            }
        }

        return $filtered === [] ? null : $filtered;
    }

    /**
     * VR2/VR3: the gender split and the education breakdown can never claim
     * more respondents than the recorded total.
     *
     * @param  array<string, mixed>  $validated
     */
    private function validateRespondents(array $validated): void
    {
        $total = $validated['respondents_total'] ?? null;
        $male = $validated['respondents_male'] ?? null;
        $female = $validated['respondents_female'] ?? null;
        $education = $validated['education'] ?? null;

        if ($education !== null) {
            $unknown = array_keys(array_diff_key($education, array_flip(self::EDUCATION_KEYS)));

            if ($unknown !== []) {
                throw ValidationException::withMessages([
                    'education' => 'Unknown education keys: '.implode(', ', $unknown),
                ]);
            }
        }

        if ($total !== null && $male !== null && $female !== null && $male + $female > $total) {
            throw ValidationException::withMessages([
                'respondents_male' => 'Jumlah laki-laki + perempuan melebihi total responden.',
            ]);
        }

        if ($education !== null && $total !== null && array_sum(array_map('intval', $education)) > $total) {
            throw ValidationException::withMessages([
                'education' => 'Jumlah pendidikan melebihi total responden.',
            ]);
        }
    }
}
