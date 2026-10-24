<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

use App\Models\SippSchedule;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

/**
 * DB write layer for SIPP schedule reconciliation.
 *
 * Validated complete date snapshots update natural keys and permanently delete
 * missing rows. Fetchers must establish completeness before calling reconcileDate.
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
        $count = 0;
        $dates = [];
        foreach ($rows as $row) {
            $date = $row['hearing_date'] ?? '';
            if (! is_string($date)) {
                throw new \InvalidArgumentException('Invalid SIPP hearing date.');
            }
            $dates[$date][] = $row;
        }

        // Validate the entire input before the first write, even on this legacy
        // non-authoritative path. It never deletes rows.
        foreach ($dates as $date => $dateRows) {
            $dates[$date] = $this->prepareDateRows($date, $dateRows);
        }
        foreach ($dates as $date => $dateRows) {
            $count += $this->writeDateRows($date, $dateRows, false)['rows_upserted'];
        }

        return $count;
    }

    /**
     * The legacy rows_deactivated wire name now counts permanent deletions.
     *
     * @param  list<array<string, mixed>>  $rows
     * @return array{rows_upserted:int, rows_deactivated:int}
     */
    public function reconcileDate(string $date, array $rows): array
    {
        return $this->reconcilePreparedDate($date, $this->prepareDateRows($date, $rows));
    }

    /**
     * Internal write seam: callers must first validate with prepareDateRows().
     *
     * @internal
     *
     * @param  list<array<string,mixed>>  $preparedRows
     * @return array{rows_upserted:int, rows_deactivated:int}
     */
    public function reconcilePreparedDate(string $date, array $preparedRows): array
    {
        return $this->writeDateRows($date, $preparedRows, true);
    }

    /**
     * @param  list<array<string,mixed>>  $rows
     * @return list<array<string,mixed>>
     */
    public function prepareDateRows(string $date, array $rows): array
    {
        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if ($parsed === false || $parsed->format('Y-m-d') !== $date) {
            throw new \InvalidArgumentException('Invalid SIPP reconciliation date: '.$date);
        }

        $normalized = [];
        foreach ($rows as $row) {
            $validator = Validator::make($row, [
                'case_number' => ['required', 'string', 'max:255'],
                'hearing_date' => ['required', 'date_format:Y-m-d'],
                'hearing_time' => ['nullable', 'string', 'max:16'],
                'agenda' => ['nullable', 'string', 'max:255'],
                'courtroom' => ['nullable', 'string', 'max:255'],
                'parties_summary' => ['nullable', 'string', 'max:2000'],
                'source_url' => ['required', 'string', 'max:512'],
                'raw_payload' => ['nullable', 'array'],
            ]);
            if ($validator->fails()) {
                throw new \InvalidArgumentException('Invalid SIPP row: '.$validator->errors()->first());
            }
            if ($row['hearing_date'] !== $date) {
                throw new \InvalidArgumentException('SIPP row date '.$row['hearing_date'].' does not match '.$date);
            }

            $case = trim($row['case_number']);
            if ($case === '') {
                throw new \InvalidArgumentException('SIPP case number must not be blank.');
            }
            $attributes = [
                'external_id' => sha1($case.'|'.$date),
                'case_number' => $case,
                'hearing_date' => $date,
                'hearing_time' => $row['hearing_time'] ?? null,
                'agenda' => $row['agenda'] ?? null,
                'courtroom' => $row['courtroom'] ?? null,
                'parties_summary' => $row['parties_summary'] ?? null,
                'source_url' => $row['source_url'],
            ];
            // SIPP case codes are case-insensitive on production MySQL. Keep
            // display spelling, but match variants identically on SQLite too.
            $key = mb_strtolower($case);
            $previous = $normalized[$key] ?? null;
            if ($previous !== null) {
                $comparable = $attributes;
                unset($previous['raw_payload'], $previous['external_id'], $previous['case_number']);
                unset($comparable['external_id'], $comparable['case_number']);
                if ($previous !== $comparable) {
                    throw new \InvalidArgumentException('Conflicting SIPP schedules for '.$case.' on '.$date);
                }

                continue;
            }
            $normalized[$key] = $attributes + ['raw_payload' => $row['raw_payload'] ?? null];
        }

        return array_values($normalized);
    }

    /**
     * @param  list<array<string,mixed>>  $rows
     * @return array{rows_upserted:int, rows_deactivated:int}
     */
    private function writeDateRows(string $date, array $rows, bool $prune): array
    {
        // This short write lock is shared by every entry point and cannot be
        // stolen by the legacy whole-run orphan-lock recovery path.
        return Cache::lock('sipp-schedule-date:'.$date, 600)->block(5, function () use ($date, $rows, $prune): array {
            return DB::transaction(function () use ($date, $rows, $prune): array {
                $existing = SippSchedule::query()->whereDate('hearing_date', $date)
                    ->orderBy('id')->lockForUpdate()->get()
                    ->groupBy(fn (SippSchedule $row): string => mb_strtolower(trim($row->case_number)));
                $retained = [];
                foreach ($rows as $attributes) {
                    $matches = $existing->get(mb_strtolower($attributes['case_number']));
                    $row = $matches?->firstWhere('external_id', $attributes['external_id'])
                        ?? $matches?->first()
                        ?? new SippSchedule;
                    $row->fill($attributes + [
                        'is_active' => true,
                        'last_seen_at' => now(),
                        'deactivated_at' => null,
                    ])->save();
                    $retained[] = $row->getKey();
                }

                $deleted = $prune
                    ? SippSchedule::query()->whereDate('hearing_date', $date)->whereNotIn('id', $retained)->delete()
                    : 0;

                return ['rows_upserted' => count($rows), 'rows_deactivated' => $deleted];
            });
        });
    }
}
