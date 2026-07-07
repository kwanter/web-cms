<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\IntegrationRunResource;
use App\Http\Resources\Api\V1\Admin\SippScheduleResource;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use App\Support\Integrations\SippSyncService;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminSippScheduleController extends Controller
{
    public function status(): JsonResponse
    {
        $lastRun = IntegrationRun::where('integration_name', 'sipp')
            ->orderByDesc('started_at')
            ->orderByDesc('id')
            ->first();

        $totalSchedules = SippSchedule::query()->count();
        $activeSchedules = SippSchedule::query()->where('is_active', true)->count();

        return response()->json([
            'data' => $lastRun ? new IntegrationRunResource($lastRun) : null,
            'stats' => [
                'total' => $totalSchedules,
                'active' => $activeSchedules,
            ],
        ]);
    }

    /**
     * Trigger a SIPP schedule sync.
     *
     * Routing contract (governing plan, "Admin API And Frontend Behavior"):
     * - No `date`  -> rolling window (today..today+14d) via syncRollingWindow().
     * - `date` set -> single-date repair via syncDate().
     *
     * HTTP contract (T4):
     * - 200 for success/partial — payload carries the SippSyncSummary envelope.
     * - 409 Conflict when the operation lock is held — no new IntegrationRun row
     *   is created by the service in that case; payload carries lock + active run id.
     * - 422 for malformed date input (syncDate validates Y-m-d up front).
     * - 5xx only for hard abort (unexpected throw).
     *
     * Restricted to admin_it via route middleware — performs outbound third-party HTTP.
     */
    public function sync(Request $request): JsonResponse
    {
        $date = $request->input('date'); // YYYY-MM-DD or null
        $service = app(SippSyncService::class);

        try {
            $summary = $date !== null && $date !== ''
                ? $service->syncDate((string) $date)
                : $service->syncRollingWindow();
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'Sinkronisasi gagal: '.$e->getMessage(),
            ], 500);
        }

        // Lock-held: 409 Conflict. No new run row was created by the service;
        // surface the active run id so the frontend can link to the in-flight op.
        if (($summary->lock['acquired'] ?? true) === false) {
            return response()->json([
                'lock' => ['acquired' => false],
                'active_run_id' => $summary->activeRunId,
                'message' => 'Sinkronisasi SIPP sedang berjalan.',
            ], 409);
        }

        $run = $summary->runId !== null
            ? IntegrationRun::find($summary->runId)
            : null;

        return response()->json([
            'data' => $run ? new IntegrationRunResource($run) : null,
            'status' => $summary->status,
            'synced_count' => $summary->rowsUpserted,
            'deactivated_count' => $summary->rowsDeactivated,
            'requested_dates' => $summary->requestedDates,
            'successful_dates' => $summary->successfulDates,
            'failed_dates' => $summary->failedDates,
            'warnings' => $summary->warnings,
            'lock' => ['acquired' => true],
        ], 200);
    }

    public function index(Request $request): JsonResponse
    {
        $query = SippSchedule::query()->orderByDesc('hearing_date');

        if ($request->filled('date')) {
            $query->whereDate('hearing_date', $request->input('date'));
        }

        if ($request->filled('search')) {
            $search = LikePattern::contains((string) $request->input('search'));
            $query->where(function ($q) use ($search): void {
                $q->where('case_number', 'like', $search)
                    ->orWhere('agenda', 'like', $search);
            });
        }

        $schedules = $query->paginate(20);

        return response()->json([
            'data' => SippScheduleResource::collection($schedules->items()),
            'meta' => [
                'current_page' => $schedules->currentPage(),
                'last_page' => $schedules->lastPage(),
                'per_page' => $schedules->perPage(),
                'total' => $schedules->total(),
            ],
        ]);
    }
}
