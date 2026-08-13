<?php

declare(strict_types=1);

namespace App\Services\Integrations;

/**
 * Structured summary of a SIPP sync operation (rolling window or single date).
 *
 * Returned by {@see SippSyncService::syncRollingWindow()} and {@see SippSyncService::syncDate()}
 * so callers (CLI command, admin endpoint, tests) can render consistent output.
 *
 * Locked/skipped operations do NOT write an `IntegrationRun` row — the summary
 * carries the active run id so admin endpoints can surface why work did not run.
 */
final class SippSyncSummary
{
    /**
     * @param  list<string>  $requestedDates  Backend-local dates the operation attempted (Y-m-d).
     * @param  list<string>  $successfulDates  Dates that completed with a reconcilable parse result.
     * @param  list<array{date:string, message:string}>  $failedDates  Dates that errored or returned unrecognized HTML.
     * @param  list<string>  $warnings  Cross-date warnings (e.g. parser drift).
     * @param  array{acquired:bool}  $lock  Lock acquisition outcome. When `acquired=false`, the caller is the second entrant.
     * @param  int|null  $activeRunId  ID of the run that holds the lock when `lock.acquired=false`; null otherwise.
     * @param  int|null  $runId  ID of the IntegrationRun row this summary wrote (null when the operation skipped/locked).
     */
    public function __construct(
        public readonly string $status,
        public readonly array $requestedDates = [],
        public readonly array $successfulDates = [],
        public readonly array $failedDates = [],
        public readonly array $warnings = [],
        public readonly int $rowsUpserted = 0,
        public readonly int $rowsDeactivated = 0,
        public readonly array $lock = ['acquired' => true],
        public readonly ?int $activeRunId = null,
        public readonly ?int $runId = null,
        public readonly ?string $date = null,
    ) {}

    public function toArray(): array
    {
        return [
            'status' => $this->status,
            'synced_count' => $this->rowsUpserted,
            'deactivated_count' => $this->rowsDeactivated,
            'requested_dates' => $this->requestedDates,
            'successful_dates' => $this->successfulDates,
            'failed_dates' => $this->failedDates,
            'warnings' => $this->warnings,
            'lock' => $this->lock,
            'active_run_id' => $this->activeRunId,
            'run_id' => $this->runId,
            'date' => $this->date,
        ];
    }
}
