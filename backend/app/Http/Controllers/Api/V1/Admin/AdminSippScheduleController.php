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

    public function sync(Request $request): JsonResponse
    {
        $date = $request->input('date'); // YYYY-MM-DD format
        $service = app(SippSyncService::class);

        try {
            $count = $service->sync(null, $date);
            $lastRun = IntegrationRun::where('integration_name', 'sipp')
                ->orderByDesc('started_at')
                ->first();

            return response()->json([
                'data' => $lastRun ? new IntegrationRunResource($lastRun) : null,
                'synced_count' => $count,
            ]);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'Sinkronisasi gagal: '.$e->getMessage(),
            ], 500);
        }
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
