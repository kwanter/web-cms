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

    /**
     * A running run older than this is dead (the process died mid-sync —
     * server restart, killed worker — so nothing will ever finalize it).
     * Matches the SIPP sync lock TTL; RSS/YouTube finish in seconds.
     */
    public const STALE_THRESHOLD_SECONDS = 900;

    /** @param array<string, mixed> $meta */
    public function start(string $integration, string $source, array $meta = []): IntegrationRun
    {
        // A dead predecessor must not linger as "running" — finalize it before
        // recording the new run so history stays truthful.
        $this->finalizeStaleRuns($integration);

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
     * Finalize runs stuck in "running" past the stale threshold (dead
     * process: crash, restart, killed worker — their catch blocks never ran).
     * Called from start() and the SIPP sync lock-recovery path. Admin status
     * reads are observational and never finalize persisted runs.
     *
     * @return int the number of runs finalized
     */
    public function finalizeStaleRuns(string $integration): int
    {
        $stale = IntegrationRun::query()
            ->where('integration_name', $integration)
            ->where('status', self::STATUS_RUNNING)
            ->where('started_at', '<=', now()->subSeconds(self::STALE_THRESHOLD_SECONDS))
            ->get();

        foreach ($stale as $run) {
            $this->fail($run, sprintf(
                'Run never completed within %d seconds (the sync process most likely died mid-run, e.g. a server restart); auto-finalized.',
                self::STALE_THRESHOLD_SECONDS,
            ));
        }

        if ($stale->isNotEmpty()) {
            Log::warning('Auto-finalized stale integration runs.', [
                'integration' => $integration,
                'count' => $stale->count(),
                'run_ids' => $stale->pluck('id')->all(),
            ]);
        }

        return $stale->count();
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
