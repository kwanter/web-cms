<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\CaseStatisticResource;
use App\Models\CaseStatistic;
use App\Models\Setting;
use App\Services\Cache\PublicCacheInvalidator;
use App\Services\Integrations\IntegrationRunCoordinator;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\Sipp\SippApiRowMapper;
use App\Services\Integrations\Sipp\SippStatisticsPolicy;
use App\Services\Integrations\SippSyncService;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class CaseStatisticController extends Controller
{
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

        $perPage = $request->filled('per_page')
            ? min(max($request->integer('per_page'), 1), 100)
            : 15;

        $paginated = $query->paginate($perPage);

        return CaseStatisticResource::collection($paginated)->response();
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

    public function importCapabilities(): JsonResponse
    {
        return response()->json(['snapshot' => 'sipp-statistics-snapshot/v1']);
    }

    /**
     * Push-import: accept statistics fetched by a machine that CAN reach SIPP
     * (office LAN) as a versioned COMPLETE snapshot for one period. The exact
     * `snapshot` marker gates reconciliation — payloads without it (old
     * producers) are rejected before any write, so a legacy upsert can never
     * trigger the period delete. Rows are keyed by the source classification
     * ID because SIPP labels duplicate across distinct IDs (33/34). All
     * validation, including ID uniqueness, runs before the transaction; the
     * transaction then replaces only the requested period (stale and manual
     * rows inside it included, per the approved reconciliation contract) and
     * commits atomically — other periods are never touched.
     */
    public function import(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'snapshot' => ['required', 'string', 'in:sipp-statistics-snapshot/v1'],
            'period' => ['required', 'string', 'regex:/^\d{4}-\d{2}$/'],
            'total_sisa' => ['required', 'integer', 'min:0'],
            'rows' => ['required', 'array', 'min:1', 'max:500'],
            'rows.*.case_type' => ['required', 'in:pidana,perdata'],
            'rows.*.classification' => ['required', 'string', 'max:255'],
            'rows.*.sipp_classification_id' => ['required', 'integer', 'min:1'],
            'rows.*.sisa_bulan_lalu' => ['required', 'integer', 'min:0'],
            'rows.*.perkara_masuk' => ['required', 'integer', 'min:0'],
            'rows.*.putus' => ['required', 'integer', 'min:0'],
            'rows.*.minutasi' => ['required', 'integer', 'min:0'],
            'rows.*.belum_minutasi' => ['required', 'integer', 'min:0'],
            'rows.*.sisa' => ['required', 'integer', 'min:0'],
        ]);

        $rows = $validated['rows'];

        $classificationIds = array_map(
            static fn (array $row): int => (int) $row['sipp_classification_id'],
            $rows,
        );

        if (count($classificationIds) !== count(array_unique($classificationIds))) {
            throw ValidationException::withMessages([
                'rows' => 'sipp_classification_id harus unik di dalam snapshot.',
            ]);
        }

        if (! SippStatisticsPolicy::matchesPublishedIds($classificationIds)) {
            throw ValidationException::withMessages([
                'rows' => 'ID klasifikasi tidak sesuai dengan manifest yang disetujui.',
            ]);
        }

        foreach ($rows as $row) {
            if (SippApiRowMapper::caseTypeForClassification((int) $row['sipp_classification_id']) !== $row['case_type']) {
                throw ValidationException::withMessages([
                    'rows' => 'Jenis perkara tidak sesuai dengan ID klasifikasi.',
                ]);
            }
        }

        if (array_sum(array_column($rows, 'sisa')) !== (int) $validated['total_sisa']) {
            throw ValidationException::withMessages([
                'total_sisa' => 'Jumlah sisa tidak sesuai dengan baris snapshot.',
            ]);
        }

        $period = $validated['period'];
        $coordinator = app(IntegrationRunCoordinator::class);

        $run = $coordinator->start('sipp_stats', 'push', [
            'operation' => 'snapshot_import',
            'period' => $period,
        ]);

        try {
            DB::transaction(function () use ($period, $rows): void {
                CaseStatistic::query()->where('period', $period)->delete();

                foreach ($rows as $row) {
                    CaseStatistic::query()->create([
                        'period' => $period,
                        'case_type' => $row['case_type'],
                        'classification' => $row['classification'],
                        'sipp_classification_id' => (int) $row['sipp_classification_id'],
                        'sisa_bulan_lalu' => $row['sisa_bulan_lalu'],
                        'perkara_masuk' => $row['perkara_masuk'],
                        'putus' => $row['putus'],
                        'minutasi' => $row['minutasi'],
                        'belum_minutasi' => $row['belum_minutasi'],
                        'sisa' => $row['sisa'],
                    ]);
                }

                Setting::query()
                    ->where('key', 'active_case_period')
                    ->where('value', '<', $period)
                    ->update(['value' => $period]);
            });
        } catch (Throwable $exception) {
            $coordinator->fail($run, $exception->getMessage(), 0, [
                'operation' => 'snapshot_import',
                'period' => $period,
            ]);

            throw $exception;
        }

        $coordinator->succeed($run, count($rows), [
            'operation' => 'snapshot_import',
            'period' => $period,
            'rows_reconciled' => count($rows),
        ]);

        app(PublicCacheInvalidator::class)->invalidate();

        return response()->json([
            'status' => 'success',
            'snapshot' => 'sipp-statistics-snapshot/v1',
            'rows_reconciled' => count($rows),
            'period' => $period,
            'run_id' => $run->getKey(),
        ]);
    }

    /**
     * Sync statistics from SIPP for a given month/year.
     * Uses upsert — existing records are updated, not duplicated.
     */
    public function sync(Request $request): JsonResponse
    {
        // Push-runner mode: see AdminSippScheduleController::sync.
        if (! IntegrationSettings::statisticsSyncEnabled()) {
            return response()->json([
                'message' => 'Sinkronisasi statistik dari server ini dimatikan (mode server push). Aktifkan kembali di Pengaturan bila jaringan sudah diperbaiki.',
            ], 409);
        }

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
