<?php

namespace App\Services\SystemHealth;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Throwable;

class HealthCheckService
{
    private const CACHE_TTL_SECONDS = 60;

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        return [
            'app' => $this->appInfo(),
            'deploy' => $this->deployInfo(),
            'db' => $this->checkDatabase(),
            'cache' => $this->checkCache(),
            'queue' => $this->checkQueue(),
            'disk' => $this->checkDisk(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function appInfo(): array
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
    public function deployInfo(): array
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
            Log::warning('Status: deploy marker unreadable', ['path' => $marker, 'error' => $e->getMessage()]);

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
    public function checkDatabase(): array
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
    public function checkCache(): array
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
    public function checkQueue(): array
    {
        return Cache::remember('status:queue', self::CACHE_TTL_SECONDS, function (): array {
            $connection = config('queue.default');

            try {
                $size = Queue::connection($connection)->size();
                $pending = is_numeric($size) ? (int) $size : null;
            } catch (Throwable $e) {
                Log::warning('Status: queue size check failed', ['error' => $e->getMessage()]);

                $pending = null;
            }

            try {
                $failed = DB::table('failed_jobs')->count();
            } catch (Throwable $e) {
                Log::warning('Status: failed_jobs count failed', ['error' => $e->getMessage()]);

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
    public function checkDisk(): array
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
