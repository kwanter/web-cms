<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Throwable;

class StatusController
{
    private const CACHE_TTL_SECONDS = 60;

    public function __invoke(Request $request): JsonResponse
    {
        // Status page must be explicitly enabled in Filament settings.
        $enabled = (bool) Setting::value('status_page_enabled', false);

        if (! $enabled) {
            return response()->json([
                'status' => 'disabled',
                'message' => 'Status page is not enabled.',
            ], 503);
        }

        // Token-based auth (AUD-40): header-only so the token never leaks via
        // access logs, history, or Referer. Query-string token is rejected.
        $expected = (string) Setting::value('status_page_token', '');
        $provided = (string) $request->header('X-Status-Token', '');

        if ($expected === '' || ! hash_equals($expected, $provided)) {
            return response()->json([
                'status' => 'unauthorized',
                'message' => 'Invalid or missing status token.',
            ], 401);
        }

        return response()->json([
            'app' => $this->appInfo(),
            'deploy' => $this->deployInfo(),
            'db' => $this->checkDatabase(),
            'cache' => $this->checkCache(),
            'queue' => $this->checkQueue(),
            'disk' => $this->checkDisk(),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function appInfo(): array
    {
        $version = trim((string) (file_exists(base_path('../VERSION'))
            ? file_get_contents(base_path('../VERSION'))
            : '0.0.0'));

        return [
            'name' => (string) config('app.name'),
            'version' => $version,
            'environment' => (string) app()->environment(),
            'maintenance' => (bool) app()->isDownForMaintenance(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function deployInfo(): array
    {
        $marker = storage_path('app/last_deploy.json');

        if (! is_file($marker)) {
            return [
                'at' => null,
                'sha' => null,
                'note' => 'no deploy marker found',
            ];
        }

        try {
            $payload = json_decode((string) file_get_contents($marker), true, 8, JSON_THROW_ON_ERROR);
        } catch (Throwable $e) {
            return [
                'at' => null,
                'sha' => null,
                'error' => 'deploy marker unreadable',
            ];
        }

        return [
            'at' => $payload['at'] ?? null,
            'sha' => $payload['sha'] ?? null,
            'by' => $payload['by'] ?? null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function checkDatabase(): array
    {
        return Cache::remember('status:db', self::CACHE_TTL_SECONDS, function (): array {
            try {
                $start = microtime(true);
                DB::connection()->select('SELECT 1 AS alive');
                $latency = round((microtime(true) - $start) * 1000, 2);

                return [
                    'status' => 'healthy',
                    'latency_ms' => $latency,
                    'driver' => config('database.default'),
                ];
            } catch (Throwable $e) {
                Log::warning('Status: db check failed', ['error' => $e->getMessage()]);

                return [
                    'status' => 'unhealthy',
                    'driver' => config('database.default'),
                    'error' => $e->getMessage(),
                ];
            }
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function checkCache(): array
    {
        return Cache::remember('status:cache', self::CACHE_TTL_SECONDS, function (): array {
            $driver = config('cache.default');
            $key = '__status_probe_'.bin2hex(random_bytes(4));

            try {
                Cache::put($key, '1', 10);
                $hit = Cache::get($key) === '1';
                Cache::forget($key);

                return [
                    'status' => $hit ? 'healthy' : 'unhealthy',
                    'driver' => $driver,
                ];
            } catch (Throwable $e) {
                Log::warning('Status: cache check failed', ['error' => $e->getMessage()]);

                return [
                    'status' => 'unhealthy',
                    'driver' => $driver,
                    'error' => $e->getMessage(),
                ];
            }
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function checkQueue(): array
    {
        return Cache::remember('status:queue', self::CACHE_TTL_SECONDS, function (): array {
            $connection = config('queue.default');

            try {
                $size = Queue::connection($connection)->size();
                $pending = is_numeric($size) ? (int) $size : null;
            } catch (Throwable $e) {
                $pending = null;
            }

            try {
                $failed = DB::table('failed_jobs')->count();
            } catch (Throwable $e) {
                $failed = null;
            }

            return [
                'connection' => $connection,
                'pending' => $pending,
                'failed' => (int) $failed,
            ];
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function checkDisk(): array
    {
        return Cache::remember('status:disk', self::CACHE_TTL_SECONDS, function (): array {
            $path = storage_path();

            try {
                $free = @disk_free_space($path);
                $total = @disk_total_space($path);

                if ($free === false || $total === false || $total === 0) {
                    return [
                        'status' => 'unknown',
                        'path' => $path,
                    ];
                }

                $usedPercent = (int) round(($total - $free) / $total * 100);

                return [
                    'status' => $usedPercent >= 95 ? 'unhealthy' : 'healthy',
                    'path' => $path,
                    'free_gb' => round($free / 1024 / 1024 / 1024, 2),
                    'total_gb' => round($total / 1024 / 1024 / 1024, 2),
                    'percent_used' => $usedPercent,
                ];
            } catch (Throwable $e) {
                Log::warning('Status: disk check failed', ['error' => $e->getMessage()]);

                return [
                    'status' => 'unknown',
                    'path' => $path,
                    'error' => $e->getMessage(),
                ];
            }
        });
    }
}
