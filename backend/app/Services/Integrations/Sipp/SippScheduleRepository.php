<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

use App\Models\SippSchedule;

/**
 * DB write layer for SIPP schedule reconciliation.
 *
 * Handles upsert of parsed rows and deactivation of rows that were NOT
 * returned by a confident fetch. Reconciliation is strictly scoped by
 * hearing_date; failed/unrecognized fetches skip deactivation entirely.
 */
class SippScheduleRepository
{
    /**
     * Upsert parsed rows. Bumps `last_seen_at` on existing rows so audit trail
     * distinguishes "freshly fetched" from "leftover from prior sync".
     *
     * @param  list<array<string, mixed>>  $rows
     */
    public function upsertReturnedRows(array $rows): int
    {
        $now = now();
        $count = 0;

        foreach ($rows as $schedule) {
            SippSchedule::query()->updateOrCreate(
                ['external_id' => $schedule['external_id']],
                array_merge($schedule, [
                    'is_active' => true,
                    'last_seen_at' => $now,
                    'deactivated_at' => null,
                ])
            );
            $count++;
        }

        return $count;
    }

    /**
     * Mark active rows for `$date` inactive when they were NOT returned by the
     * current confident fetch.
     *
     * @param  list<array<string, mixed>>  $returnedRows
     */
    public function deactivateMissingRowsForDate(string $date, array $returnedRows): int
    {
        $returnedIds = array_column($returnedRows, 'external_id');

        $query = SippSchedule::query()
            ->whereDate('hearing_date', $date)
            ->where('is_active', true)
            ->whereNotIn('external_id', $returnedIds);

        $count = (clone $query)->count();
        if ($count === 0) {
            return 0;
        }

        $query->update([
            'is_active' => false,
            'deactivated_at' => now(),
        ]);

        return $count;
    }
}
