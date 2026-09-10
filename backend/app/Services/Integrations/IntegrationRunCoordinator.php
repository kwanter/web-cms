<?php

namespace App\Services\Integrations;

use App\Models\IntegrationRun;
use Closure;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Shared IntegrationRun lifecycle for the sync services: create the running
 * row, terminalize it (success/partial/failed), and rethrow failures so
 * callers keep their existing semantics. Cache invalidation stays with the
 * callers — RSS/YouTube invalidate only when items were written, SIPP on
 * every terminal state, and the model observers invalidate per write
 * regardless.
 */
class IntegrationRunCoordinator
{
    public const STATUS_RUNNING = 'running';

    public const STATUS_SUCCESS = 'success';

    public const STATUS_PARTIAL = 'partial';

    public const STATUS_FAILED = 'failed';

    /** @param array<string, mixed> $meta */
    public function start(string $integration, string $source, array $meta = []): IntegrationRun
    {
        $attributes = [
            'integration_name' => $integration,
            'source' => $source,
            'status' => self::STATUS_RUNNING,
            'started_at' => now(),
        ];

        if ($meta !== []) {
            $attributes['meta_json'] = $meta;
        }

        return IntegrationRun::query()->create($attributes);
    }

    /**
     * Simple lifecycle: execute $operation, mark success with its item
     * count, or mark failed and rethrow. The closure's int return value is
     * passed through unchanged.
     *
     * @param  Closure(): int  $operation
     */
    public function run(string $integration, string $source, Closure $operation): int
    {
        $run = $this->start($integration, $source);

        try {
            $count = $operation();
        } catch (Throwable $exception) {
            $this->fail($run, $exception->getMessage());

            throw $exception;
        }

        $this->succeed($run, $count);

        return $count;
    }

    /** @param array<string, mixed> $meta */
    public function succeed(IntegrationRun $run, int $itemsSynced = 0, array $meta = []): void
    {
        $this->finalize($run, self::STATUS_SUCCESS, $itemsSynced, null, $meta);
    }

    /**
     * Terminal state for mixed outcomes (SIPP rolling-window shape). Unused until a caller needs it.
     *
     * @param  array<string, mixed>  $meta
     */
    public function partial(IntegrationRun $run, int $itemsSynced = 0, array $meta = []): void
    {
        $this->finalize($run, self::STATUS_PARTIAL, $itemsSynced, null, $meta);
    }

    /** @param array<string, mixed> $meta */
    public function fail(IntegrationRun $run, string $errorMessage, int $itemsSynced = 0, array $meta = []): void
    {
        Log::warning('Integration sync failed.', [
            'integration' => $run->integration_name,
            'source' => $run->source,
            'run_id' => $run->getKey(),
            'error' => $errorMessage,
        ]);

        $this->finalize($run, self::STATUS_FAILED, $itemsSynced, $errorMessage, $meta);
    }

    /** @param array<string, mixed> $meta */
    private function finalize(IntegrationRun $run, string $status, int $itemsSynced, ?string $errorMessage, array $meta): void
    {
        $attributes = [
            'status' => $status,
            'items_synced' => $itemsSynced,
            'finished_at' => now(),
        ];

        if ($errorMessage !== null) {
            $attributes['error_message'] = $errorMessage;
        }

        if ($meta !== []) {
            $attributes['meta_json'] = $meta;
        }

        $run->update($attributes);
    }
}
