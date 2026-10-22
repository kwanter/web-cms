<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\SippSchedule;
use Illuminate\Console\Command;

class ReportSippScheduleDuplicates extends Command
{
    protected $signature = 'sipp:schedule-duplicates';

    protected $description = 'Report duplicate case/date schedule keys without modifying data';

    public function handle(): int
    {
        $invalidKeys = [];
        foreach (SippSchedule::query()->select(['id', 'case_number', 'hearing_date'])->cursor() as $row) {
            if ($row->hearing_date === null || trim($row->case_number) === '' || trim($row->case_number) !== $row->case_number) {
                $invalidKeys[] = [$row->id, $row->getRawOriginal('hearing_date'), $row->case_number];
            }
        }

        if ($invalidKeys !== []) {
            $this->warn('Invalid legacy keys: missing date, blank case number or surrounding whitespace.');
            $this->table(['ID', 'Date', 'Case number'], $invalidKeys);
            $this->warn('Repair missing dates explicitly after a backup; they cannot be reconciled as a dated snapshot.');
        }

        $duplicates = SippSchedule::query()
            ->selectRaw('hearing_date, MIN(case_number) AS case_number, COUNT(*) AS duplicate_count')
            ->groupByRaw('hearing_date, LOWER(TRIM(case_number))')
            ->havingRaw('COUNT(*) > 1')
            ->orderBy('hearing_date')
            ->get();

        if ($duplicates->isEmpty() && $invalidKeys === []) {
            $this->info('No duplicate schedules.');

            return self::SUCCESS;
        }

        $this->table(['Date', 'Case number', 'Rows'], $duplicates->map(fn ($row): array => [
            $row->getRawOriginal('hearing_date'),
            $row->case_number,
            $row->getAttribute('duplicate_count'),
        ])->all());
        $this->warn('Read-only report. Back up the database and reconcile each date from a complete SIPP snapshot before applying the unique index.');

        return self::FAILURE;
    }
}
