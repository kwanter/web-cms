<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

/**
 * Date-range management and status aggregation for SIPP sync operations.
 *
 * Pure logic — no I/O, no DB. The rolling window (today through today+14d)
 * and the per-run status derivation live here so the service stays focused
 * on orchestration.
 */
class SippSyncCoordinator
{
    public const STATUS_RUNNING = 'running';

    public const STATUS_SUCCESS = 'success';

    public const STATUS_PARTIAL = 'partial';

    public const STATUS_FAILED = 'failed';

    /**
     * Build the rolling window: today through today + 14 days, in app timezone.
     *
     * @return list<string> Y-m-d dates.
     */
    public function buildRollingWindowDates(): array
    {
        $start = now(config('app.timezone'))->startOfDay();
        $dates = [];

        for ($i = 0; $i <= 14; $i++) {
            $dates[] = $start->copy()->addDays($i)->toDateString();
        }

        return $dates;
    }

    /**
     * Aggregate status: failed if zero successful dates, partial if some succeed,
     * success if all succeed.
     *
     * @param  list<string>  $requested
     * @param  list<string>  $successful
     * @param  list<array{date:string, message:string}>  $failed
     */
    public function aggregateStatus(array $requested, array $successful, array $failed): string
    {
        if ($successful === []) {
            return self::STATUS_FAILED;
        }

        if ($failed !== [] || count($successful) < count($requested)) {
            return self::STATUS_PARTIAL;
        }

        return self::STATUS_SUCCESS;
    }
}
