<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\SippSchedule;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SippScheduleUniquenessTest extends TestCase
{
    use RefreshDatabase;

    public function test_database_rejects_two_schedules_for_the_same_case_and_date(): void
    {
        SippSchedule::factory()->create([
            'case_number' => '11/Pdt.G/2026/PN Tgt',
            'hearing_date' => '2026-10-22',
        ]);

        $this->expectException(QueryException::class);

        SippSchedule::factory()->create([
            'case_number' => '11/Pdt.G/2026/PN Tgt',
            'hearing_date' => '2026-10-22',
        ]);
    }

    public function test_same_case_on_different_dates_remains_valid(): void
    {
        foreach (['2026-10-22', '2026-10-23'] as $date) {
            SippSchedule::factory()->create([
                'case_number' => '11/Pdt.G/2026/PN Tgt',
                'hearing_date' => $date,
            ]);
        }

        $this->assertDatabaseCount('sipp_schedules', 2);
    }

    public function test_different_cases_on_the_same_date_remain_valid(): void
    {
        foreach (['11/Pdt.G/2026/PN Tgt', '12/Pdt.G/2026/PN Tgt'] as $case) {
            SippSchedule::factory()->create(['case_number' => $case, 'hearing_date' => '2026-10-22']);
        }

        $this->assertDatabaseCount('sipp_schedules', 2);
    }

    public function test_noncanonical_legacy_keys_block_migration_without_changes(): void
    {
        $migration = require database_path('migrations/2026_10_22_000001_enforce_sipp_schedule_case_date_unique.php');
        $migration->down();
        SippSchedule::factory()->create([
            'case_number' => ' 11/Pdt.G/2026/PN Tgt ',
            'hearing_date' => '2026-10-22',
        ]);
        SippSchedule::factory()->create(['hearing_date' => null]);
        $before = SippSchedule::query()->get()->toArray();

        $this->artisan('sipp:schedule-duplicates')
            ->expectsOutputToContain('Invalid legacy keys')
            ->assertFailed();

        try {
            $migration->up();
            $this->fail('Noncanonical keys require explicit repair before installing the index.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('sipp:schedule-duplicates', $exception->getMessage());
        }

        $this->assertSame($before, SippSchedule::query()->get()->toArray());
    }

    public function test_duplicate_report_does_not_change_any_rows(): void
    {
        SippSchedule::factory()->create([
            'case_number' => '11/Pdt.G/2026/PN Tgt',
            'hearing_date' => '2026-10-22',
        ]);
        $before = SippSchedule::query()->get()->toArray();

        $this->artisan('sipp:schedule-duplicates')
            ->expectsOutputToContain('No duplicate schedules')
            ->assertSuccessful();

        $this->assertSame($before, SippSchedule::query()->get()->toArray());
    }

    public function test_legacy_duplicates_block_the_index_without_deleting_rows(): void
    {
        $migration = require database_path('migrations/2026_10_22_000001_enforce_sipp_schedule_case_date_unique.php');
        $migration->down();
        SippSchedule::factory()->count(2)->create([
            'case_number' => '11/Pdt.G/2026/PN Tgt',
            'hearing_date' => '2026-10-22',
        ]);
        $before = SippSchedule::query()->get()->toArray();

        $this->artisan('sipp:schedule-duplicates')
            ->expectsOutputToContain('11/Pdt.G/2026/PN Tgt')
            ->assertFailed();

        try {
            $migration->up();
            $this->fail('The index must not be installed over legacy duplicates.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('sipp:schedule-duplicates', $exception->getMessage());
        }

        $this->assertSame($before, SippSchedule::query()->get()->toArray());
    }

    public function test_case_variant_legacy_duplicates_are_reported_and_block_migration(): void
    {
        $migration = require database_path('migrations/2026_10_22_000001_enforce_sipp_schedule_case_date_unique.php');
        $migration->down();
        foreach (['11/Pdt.G/2026/PN Tgt', '11/PDT.G/2026/PN TGT'] as $case) {
            SippSchedule::factory()->create(['case_number' => $case, 'hearing_date' => '2026-10-22']);
        }

        $this->artisan('sipp:schedule-duplicates')->assertFailed();
        try {
            $migration->up();
            $this->fail('Case variants must not bypass the duplicate guard on SQLite.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('sipp:schedule-duplicates', $exception->getMessage());
        }
        $this->assertDatabaseCount('sipp_schedules', 2);
    }
}
