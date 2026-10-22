<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('sipp_schedules')->select(['case_number', 'hearing_date'])->cursor() as $row) {
            if ($row->hearing_date === null || trim($row->case_number) === '' || trim($row->case_number) !== $row->case_number) {
                throw new RuntimeException('Invalid legacy SIPP keys remain (missing date, blank case or surrounding whitespace). Run php artisan sipp:schedule-duplicates and arrange explicit backed-up repair before retrying. No schedules have been changed by this migration.');
            }
        }

        $duplicates = DB::table('sipp_schedules')
            ->select('hearing_date')
            ->groupByRaw('hearing_date, LOWER(TRIM(case_number))')
            ->havingRaw('COUNT(*) > 1')
            ->exists();

        if ($duplicates) {
            throw new RuntimeException('Duplicate SIPP case/date keys remain. Run php artisan sipp:schedule-duplicates, back up the database, then reconcile the reported dates from complete SIPP snapshots before retrying this migration. No schedules have been deleted by this migration.');
        }

        Schema::table('sipp_schedules', function (Blueprint $table): void {
            $table->unique(['case_number', 'hearing_date'], 'sipp_schedules_case_date_unique');
        });
    }

    public function down(): void
    {
        Schema::table('sipp_schedules', function (Blueprint $table): void {
            $table->dropUnique('sipp_schedules_case_date_unique');
        });
    }
};
