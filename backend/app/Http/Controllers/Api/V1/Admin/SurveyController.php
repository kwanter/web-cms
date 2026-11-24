<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\SurveyResource;
use App\Models\Survey;
use App\Support\LikePattern;
use Illuminate\Database\QueryException;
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

    public function __construct()
    {
        // Enforce SurveyPolicy on every resource action. Both admin tiers
        // remain authorized (see the policy); without this call the policy
        // is inert and future policy edits would silently do nothing.
        $this->authorizeResource(Survey::class, 'survey');
    }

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
            'link_detail' => $this->linkDetailRules(),
            'summary' => ['nullable', 'string'],
            'respondents_total' => ['nullable', 'integer', 'min:0'],
            'respondents_male' => ['nullable', 'integer', 'min:0'],
            'respondents_female' => ['nullable', 'integer', 'min:0'],
            'edu_tidak_sekolah' => ['nullable', 'integer', 'min:0'],
            'edu_sd' => ['nullable', 'integer', 'min:0'],
            'edu_smp' => ['nullable', 'integer', 'min:0'],
            'edu_sma_smk' => ['nullable', 'integer', 'min:0'],
            'edu_d1' => ['nullable', 'integer', 'min:0'],
            'edu_d2' => ['nullable', 'integer', 'min:0'],
            'edu_d3' => ['nullable', 'integer', 'min:0'],
            'edu_d4' => ['nullable', 'integer', 'min:0'],
            'edu_s1' => ['nullable', 'integer', 'min:0'],
            'edu_s2' => ['nullable', 'integer', 'min:0'],
            'edu_s3' => ['nullable', 'integer', 'min:0'],
        ]);

        $this->validateRespondents($validated);

        $this->assertUniquePeriod($validated['survey_type'], $validated['period']);

        try {
            $survey = Survey::query()->create($validated);
        } catch (QueryException $e) {
            $this->throwIfDuplicatePeriod($e);

            throw $e;
        }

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
            'link_detail' => $this->linkDetailRules(),
            'summary' => ['nullable', 'string'],
            'respondents_total' => ['nullable', 'integer', 'min:0'],
            'respondents_male' => ['nullable', 'integer', 'min:0'],
            'respondents_female' => ['nullable', 'integer', 'min:0'],
            'edu_tidak_sekolah' => ['nullable', 'integer', 'min:0'],
            'edu_sd' => ['nullable', 'integer', 'min:0'],
            'edu_smp' => ['nullable', 'integer', 'min:0'],
            'edu_sma_smk' => ['nullable', 'integer', 'min:0'],
            'edu_d1' => ['nullable', 'integer', 'min:0'],
            'edu_d2' => ['nullable', 'integer', 'min:0'],
            'edu_d3' => ['nullable', 'integer', 'min:0'],
            'edu_d4' => ['nullable', 'integer', 'min:0'],
            'edu_s1' => ['nullable', 'integer', 'min:0'],
            'edu_s2' => ['nullable', 'integer', 'min:0'],
            'edu_s3' => ['nullable', 'integer', 'min:0'],
        ]);

        $merged = array_merge($survey->only(array_merge(
            ['respondents_total', 'respondents_male', 'respondents_female', 'score', 'max_score'],
            array_map(fn (string $key): string => 'edu_'.$key, self::EDUCATION_KEYS)
        )), $validated);

        $this->validateRespondents($merged);

        $this->assertUniquePeriod(
            (string) ($merged['survey_type'] ?? $survey->survey_type),
            (string) ($merged['period'] ?? $survey->period),
            $survey->id
        );

        try {
            $survey->update($validated);
        } catch (QueryException $e) {
            $this->throwIfDuplicatePeriod($e);

            throw $e;
        }

        return response()->json(['data' => new SurveyResource($survey)]);
    }

    public function destroy(Survey $survey): Response
    {
        $survey->delete();

        return response()->noContent();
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

        if ($total !== null && $male !== null && $female !== null && $male + $female > $total) {
            throw ValidationException::withMessages([
                'respondents_male' => 'Jumlah laki-laki + perempuan melebihi total responden.',
            ]);
        }

        $educationSum = 0;
        foreach (self::EDUCATION_KEYS as $key) {
            $educationSum += (int) ($validated['edu_'.$key] ?? 0);
        }

        if ($total !== null && $educationSum > $total) {
            throw ValidationException::withMessages([
                'education' => 'Jumlah pendidikan melebihi total responden.',
            ]);
        }

        $score = $validated['score'] ?? null;
        $maxScore = $validated['max_score'] ?? null;

        if ($score !== null && $maxScore !== null && (float) $score > (float) $maxScore) {
            throw ValidationException::withMessages([
                'score' => 'Skor melebihi skor maksimum.',
            ]);
        }
    }

    private function assertUniquePeriod(string $type, string $period, ?int $ignoreId = null): void
    {
        $exists = Survey::query()
            ->where('survey_type', $type)
            ->where('period', $period)
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'period' => 'Periode ini sudah ada untuk tipe survei tersebut.',
            ]);
        }
    }

    private function throwIfDuplicatePeriod(QueryException $e): void
    {
        $message = strtolower($e->getMessage());

        if (str_contains($message, 'surveys') && (str_contains($message, 'duplicate') || str_contains($message, 'unique'))) {
            throw ValidationException::withMessages([
                'period' => 'Periode ini sudah ada untuk tipe survei tersebut.',
            ]);
        }
    }

    /**
     * @return list<string|\Closure(string, mixed, \Closure): void>
     */
    private function linkDetailRules(): array
    {
        return [
            'nullable',
            'string',
            'max:2048',
            static function (string $attribute, mixed $value, \Closure $fail): void {
                if (! is_string($value)) {
                    return;
                }

                if (preg_match('/[\s\x00-\x1f\x7f\\\\]/', $value) === 1) {
                    $fail('Link detail tidak boleh mengandung spasi, karakter kontrol, atau backslash.');

                    return;
                }

                if (str_starts_with($value, '/')) {
                    if (preg_match('#^/(?![/\\\\])\S*$#', $value) !== 1) {
                        $fail('Path relatif link detail tidak valid.');
                    }

                    return;
                }

                $scheme = strtolower((string) parse_url($value, PHP_URL_SCHEME));
                $host = (string) parse_url($value, PHP_URL_HOST);
                if (! in_array($scheme, ['http', 'https'], true)
                    || $host === ''
                    || filter_var($value, FILTER_VALIDATE_URL) === false) {
                    $fail('Link detail harus berupa URL http(s) atau path relatif yang valid.');
                }
            },
        ];
    }
}
