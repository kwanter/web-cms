<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\IntegrationRunResource;
use App\Http\Resources\Api\V1\Admin\SippScheduleResource;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use App\Services\Integrations\IntegrationRunCoordinator;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\SippSyncService;
use App\Support\LikePattern;
use App\Support\Net\HostDiagnostics;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class AdminSippScheduleController extends Controller
{
    public function status(): JsonResponse
    {
        // Dead-process sweep: a "running" row older than the stale threshold
        // is finalized so the dashboard never shows a zombie sync state.
        app(IntegrationRunCoordinator::class)->finalizeStaleRuns('sipp');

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
        } catch (Throwable $e) {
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

    /**
     * Probe the SIPP web from THIS server: DNS resolution, HTTP reachability,
     * and (when a key is configured) whether the API accepts it. Answers the
     * operator question "can the hosting actually reach SIPP right now?" —
     * e.g. after the published IP stopped forwarding to the internal server.
     *
     * Restricted to admin_it via route middleware — performs outbound
     * third-party HTTP.
     */
    public function ping(): JsonResponse
    {
        $apiUrl = IntegrationSettings::sippApiUrl();
        $pingUrl = Str::replaceLast('/jadwal-sidang', '/ping', $apiUrl);
        $apiKey = IntegrationSettings::sippApiKey();

        $resolution = HostDiagnostics::resolveIps($pingUrl);
        $host = $resolution['host'];
        $private = $resolution['private'];

        $payload = [
            'reachable' => false,
            'host' => $host,
            'resolved_ips' => $resolution['ips'],
            'private_ip' => $private,
            'http_status' => null,
            'key' => [
                'configured' => $apiKey !== '',
                'sent' => false,
                'valid' => null,
            ],
            'message' => null,
            'checked_at' => now()->toIso8601String(),
        ];

        if ($resolution['ips'] === []) {
            $payload['message'] = "DNS lookup untuk {$host} tidak menghasilkan alamat — domain tidak dapat di-resolve dari server ini.";

            return response()->json($payload);
        }

        if ($private) {
            $payload['message'] = "{$host} resolve ke alamat privat (".implode(', ', $resolution['ips']).') — tidak dapat dijangkau dari hosting publik.';

            return response()->json($payload);
        }

        $headers = ['Accept' => 'application/json'];

        if ($apiKey !== '') {
            $headers['X-API-KEY'] = $apiKey;
            $payload['key']['sent'] = true;
        }

        try {
            $response = Http::timeout(15)
                ->withOptions(SafeOutboundUrl::fetchOptions($pingUrl))
                ->withHeaders($headers)
                ->get($pingUrl);
        } catch (Throwable $exception) {
            $diagnostic = HostDiagnostics::describe($pingUrl);

            $payload['message'] = 'Tidak dapat terhubung ke SIPP web: '.$exception->getMessage()
                .($diagnostic !== null ? " [{$diagnostic}]" : '');

            return response()->json($payload);
        }

        $payload['reachable'] = true;
        $payload['http_status'] = $response->status();

        if ($response->status() === 200) {
            $payload['key']['valid'] = $apiKey !== '';
            $payload['message'] = 'SIPP web dapat dijangkau dari hosting'
                .($apiKey !== '' ? '; API key diterima.' : '; API key belum diisi (sync akan memakai scraping HTML).');

            $rateLimit = data_get($response->json(), 'meta.rate_limit_per_minute');
            if ($rateLimit !== null) {
                $payload['rate_limit_per_minute'] = (int) $rateLimit;
            }

            return response()->json($payload);
        }

        if ($response->status() === 401) {
            $payload['key']['valid'] = false;
            $payload['message'] = 'SIPP web dapat dijangkau, tetapi API key ditolak (salah, kedaluwarsa, atau belum diisi).';

            return response()->json($payload);
        }

        $payload['message'] = "SIPP web dapat dijangkau (HTTP {$response->status()}), tetapi responsnya bukan ping yang diharapkan.";

        return response()->json($payload);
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

        return SippScheduleResource::collection($schedules)->response();
    }
}
