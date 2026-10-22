<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\SippSchedule;
use App\Services\Integrations\Sipp\SippScheduleRepository;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Reconciliation contract for {@see SippScheduleRepository::reconcileDate()}.
 *
 * Identity is the natural key case_number + hearing_date, not the old
 * case|date|time|agenda hash: a hearing that moves time or agenda (or arrives
 * from a push client with a stale external_id) must update the SAME database
 * row. Rows for a reconciled date that the confident fetch no longer returns
 * are HARD DELETED — `rows_deactivated` / `deactivated_count` keep their wire
 * names but now count deleted rows. Rows for dates outside the reconciled set
 * must never be touched, and an invalid or conflicting payload must be
 * rejected before a single write happens.
 */
class SippReconcileDateRepositoryTest extends TestCase
{
    use RefreshDatabase;

    private const DATE = '2026-10-15';

    private const OTHER_DATE = '2026-10-16';

    /**
     * @return array<string, mixed>
     */
    private function row(
        string $caseNumber,
        string $date = self::DATE,
        ?string $time = '09:00',
        ?string $agenda = 'Sidang Pertama',
        ?string $externalId = null,
    ): array {
        $row = [
            'hearing_date' => $date,
            'hearing_time' => $time,
            'case_number' => $caseNumber,
            'agenda' => $agenda,
            'courtroom' => 'Ruang 1',
            'parties_summary' => null,
            'source_url' => 'https://sipp.test/api/v1/jadwal-sidang',
            'raw_payload' => [],
            'is_active' => true,
        ];

        if ($externalId !== null) {
            $row['external_id'] = $externalId;
        }

        return $row;
    }

    private function repository(): SippScheduleRepository
    {
        return app(SippScheduleRepository::class);
    }

    private function seedRow(
        string $caseNumber,
        string $date = self::DATE,
        bool $active = true,
        ?string $externalId = null,
        string $time = '09:00',
        string $agenda = 'Sidang Pertama',
    ): SippSchedule {
        return SippSchedule::query()->create([
            'external_id' => $externalId ?? sha1(trim($caseNumber).'|'.$date),
            'hearing_date' => $date,
            'hearing_time' => $time,
            'case_number' => $caseNumber,
            'agenda' => $agenda,
            'courtroom' => 'Ruang 1',
            'source_url' => 'https://sipp.test/seeded',
            'is_active' => $active,
            'deactivated_at' => $active ? null : now()->subHour(),
        ]);
    }

    public function test_reconcile_date_returns_the_legacy_wire_counts(): void
    {
        $this->seedRow('999/Pdt.G/2026/PN.Tgt');

        $result = $this->repository()->reconcileDate(self::DATE, [
            $this->row('111/Pdt.G/2026/PN.Tgt'),
        ]);

        $this->assertSame(['rows_upserted' => 1, 'rows_deactivated' => 1], $result);
    }

    public function test_natural_key_update_keeps_the_database_id_and_replaces_a_legacy_external_id(): void
    {
        // Legacy identity: case|date|time|agenda. The re-fetch moves the hearing
        // to a new time and agenda, which under the old identity would insert a
        // duplicate row instead of updating this one.
        $legacyExternalId = sha1(implode('|', ['35/Pdt.G/2026/PN Tgt', self::DATE, '09:00', 'Sidang Pertama']));
        $existing = $this->seedRow('35/Pdt.G/2026/PN Tgt', self::DATE, true, $legacyExternalId);

        $this->repository()->reconcileDate(self::DATE, [
            $this->row('35/Pdt.G/2026/PN Tgt', self::DATE, '13:00', 'Putusan'),
        ]);

        $this->assertSame(1, SippSchedule::query()->count(), 'A moved hearing must not create a second row.');

        $updated = SippSchedule::query()->sole();
        $this->assertSame($existing->getKey(), $updated->getKey(), 'The natural key must update the existing row in place.');
        $this->assertSame(sha1('35/Pdt.G/2026/PN Tgt|'.self::DATE), $updated->external_id);
        $this->assertSame('13:00', $updated->hearing_time);
        $this->assertSame('Putusan', $updated->agenda);
        $this->assertTrue($updated->is_active);
        $this->assertNotNull($updated->last_seen_at);
    }

    public function test_repeated_reconcile_with_changed_time_and_agenda_updates_the_same_row(): void
    {
        $first = $this->repository()->reconcileDate(self::DATE, [
            $this->row('222/Pid.B/2026/PN.Tgt', self::DATE, '09:00', 'Sidang Pertama'),
        ]);

        $originalId = SippSchedule::query()->sole()->getKey();

        $second = $this->repository()->reconcileDate(self::DATE, [
            $this->row('222/Pid.B/2026/PN.Tgt', self::DATE, '14:30', 'Tuntutan'),
        ]);

        $this->assertSame(1, $first['rows_upserted']);
        $this->assertSame(1, $second['rows_upserted']);
        $this->assertSame(0, $second['rows_deactivated']);
        $this->assertSame(1, SippSchedule::query()->count());

        $row = SippSchedule::query()->sole();
        $this->assertSame($originalId, $row->getKey());
        $this->assertSame('14:30', $row->hearing_time);
        $this->assertSame('Tuntutan', $row->agenda);
    }

    public function test_identical_duplicate_payload_rows_collapse_into_one_upsert(): void
    {
        $entry = $this->row('333/Pdt.G/2026/PN.Tgt');

        $result = $this->repository()->reconcileDate(self::DATE, [$entry, $entry, $entry]);

        $this->assertSame(1, $result['rows_upserted'], 'Identical payload entries collapse to one write.');
        $this->assertSame(1, SippSchedule::query()->count());
    }

    public function test_reconcile_hard_deletes_active_and_inactive_rows_missing_from_the_payload(): void
    {
        $activeMissing = $this->seedRow('111/Pdt.G/2026/PN.Tgt', self::DATE, true);
        $inactiveMissing = $this->seedRow('222/Pdt.G/2026/PN.Tgt', self::DATE, false);
        $untouchedOtherDate = $this->seedRow('333/Pdt.G/2026/PN.Tgt', self::OTHER_DATE, true);

        $result = $this->repository()->reconcileDate(self::DATE, [
            $this->row('444/Pdt.G/2026/PN.Tgt'),
        ]);

        $this->assertSame(1, $result['rows_upserted']);
        $this->assertSame(2, $result['rows_deactivated'], 'Both active and inactive stale rows count as deletions.');

        $this->assertDatabaseMissing('sipp_schedules', ['id' => $activeMissing->getKey()]);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $inactiveMissing->getKey()]);
        $this->assertDatabaseHas('sipp_schedules', ['id' => $untouchedOtherDate->getKey()]);
        $this->assertSame(2, SippSchedule::query()->count());
    }

    public function test_reconcile_with_an_empty_payload_deletes_every_row_for_that_date_only(): void
    {
        $this->seedRow('111/Pdt.G/2026/PN.Tgt', self::DATE, true);
        $this->seedRow('222/Pdt.G/2026/PN.Tgt', self::DATE, false);
        $this->seedRow('333/Pdt.G/2026/PN.Tgt', self::OTHER_DATE, true);

        $result = $this->repository()->reconcileDate(self::DATE, []);

        $this->assertSame(0, $result['rows_upserted']);
        $this->assertSame(2, $result['rows_deactivated']);
        $this->assertSame(0, SippSchedule::query()->whereDate('hearing_date', self::DATE)->count());
        $this->assertSame(1, SippSchedule::query()->whereDate('hearing_date', self::OTHER_DATE)->count());
    }

    public function test_conflicting_case_and_date_duplicates_are_rejected_before_any_write(): void
    {
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        try {
            $this->repository()->reconcileDate(self::DATE, [
                $this->row('555/Pdt.G/2026/PN.Tgt', self::DATE, '09:00', 'Sidang Pertama'),
                $this->row('555/Pdt.G/2026/PN.Tgt', self::DATE, '13:00', 'Putusan'),
            ]);
            $this->fail('Two rows with the same case_number and hearing_date but different time/agenda must be rejected.');
        } catch (\InvalidArgumentException $exception) {
            $this->assertStringContainsString('555/Pdt.G/2026/PN.Tgt', $exception->getMessage());
        }

        $this->assertSame(1, SippSchedule::query()->count(), 'A rejected payload must not write any row.');
        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->getKey()]);
        $this->assertSame(0, SippSchedule::query()->where('case_number', '555/Pdt.G/2026/PN.Tgt')->count());
    }

    public function test_rows_whose_hearing_date_is_outside_the_reconciled_date_are_rejected_before_any_write(): void
    {
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        try {
            $this->repository()->reconcileDate(self::DATE, [
                $this->row('666/Pdt.G/2026/PN.Tgt', self::OTHER_DATE),
            ]);
            $this->fail('A row dated outside the reconciled date must be rejected, not written.');
        } catch (\InvalidArgumentException $exception) {
            $this->assertStringContainsString(self::OTHER_DATE, $exception->getMessage());
        }

        $this->assertSame(1, SippSchedule::query()->count());
        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->getKey()]);
        $this->assertSame(0, SippSchedule::query()->where('case_number', '666/Pdt.G/2026/PN.Tgt')->count());
    }

    public function test_an_invalid_reconciled_date_is_rejected_before_any_write(): void
    {
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        try {
            $this->repository()->reconcileDate('2026-13-01', []);
            $this->fail('An invalid reconciled date must be rejected.');
        } catch (\InvalidArgumentException) {
            // expected
        }

        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->getKey()]);
    }

    public function test_rows_with_a_malformed_hearing_date_are_rejected_before_any_write(): void
    {
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        try {
            $this->repository()->reconcileDate(self::DATE, [
                $this->row('777/Pdt.G/2026/PN.Tgt', '15/10/2026'),
            ]);
            $this->fail('A malformed hearing_date must be rejected before any write.');
        } catch (\InvalidArgumentException) {
            // expected
        }

        $this->assertSame(1, SippSchedule::query()->count());
        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->getKey()]);
    }

    public function test_legacy_upsert_also_uses_the_natural_key_without_deleting(): void
    {
        $legacyExternalId = sha1(implode('|', ['888/Pdt.G/2026/PN.Tgt', self::DATE, '09:00', 'Sidang Pertama']));
        $existing = $this->seedRow('888/Pdt.G/2026/PN.Tgt', self::DATE, true, $legacyExternalId);
        $unrelated = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        $upserted = $this->repository()->upsertReturnedRows([
            $this->row('888/Pdt.G/2026/PN.Tgt', self::DATE, '10:00', 'Mediasi', 'client-supplied-id'),
        ]);

        $this->assertSame(1, $upserted);
        $this->assertSame(2, SippSchedule::query()->count(), 'The legacy upsert path must never delete rows.');

        $updated = $existing->fresh();
        $this->assertSame('10:00', $updated->hearing_time);
        $this->assertSame(sha1('888/Pdt.G/2026/PN.Tgt|'.self::DATE), $updated->external_id);
        $this->assertDatabaseHas('sipp_schedules', ['id' => $unrelated->getKey()]);
    }

    public function test_complete_snapshot_repairs_legacy_duplicates_and_whitespace_before_index_installation(): void
    {
        $migration = require database_path('migrations/2026_10_22_000001_enforce_sipp_schedule_case_date_unique.php');
        $migration->down();
        $this->seedRow(' 888/Pdt.G/2026/PN.Tgt ', externalId: 'legacy-a');
        $this->seedRow('888/Pdt.G/2026/PN.Tgt', externalId: 'legacy-b');

        $result = $this->repository()->reconcileDate(self::DATE, [
            $this->row('888/Pdt.G/2026/PN.Tgt', time: '14:00', agenda: 'Putusan'),
        ]);

        $this->assertSame(['rows_upserted' => 1, 'rows_deactivated' => 1], $result);
        $row = SippSchedule::query()->sole();
        $this->assertSame('888/Pdt.G/2026/PN.Tgt', $row->case_number);
        $this->assertSame('14:00', $row->hearing_time);
        $this->assertSame('Putusan', $row->agenda);
        $migration->up();
        $this->artisan('sipp:schedule-duplicates')->assertSuccessful();
    }

    public function test_storage_failure_rolls_back_prior_writes_and_preserves_missing_rows(): void
    {
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt');
        // A legacy external ID on another date collides on the second insert.
        $other = $this->seedRow('777/Pdt.G/2026/PN.Tgt', self::OTHER_DATE, externalId: sha1('222/Pdt.G/2026/PN.Tgt|'.self::DATE));

        try {
            $this->repository()->reconcileDate(self::DATE, [
                $this->row('111/Pdt.G/2026/PN.Tgt'),
                $this->row('222/Pdt.G/2026/PN.Tgt'),
            ]);
            $this->fail('The external ID collision must fail and roll back the first insert.');
        } catch (QueryException) {
            $this->assertDatabaseCount('sipp_schedules', 2);
            $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->id]);
            $this->assertDatabaseHas('sipp_schedules', ['id' => $other->id]);
            $this->assertDatabaseMissing('sipp_schedules', ['case_number' => '111/Pdt.G/2026/PN.Tgt']);
        }
    }

    public function test_case_only_source_change_updates_the_same_record(): void
    {
        $existing = $this->seedRow('888/Pdt.G/2026/PN.Tgt');

        $this->repository()->reconcileDate(self::DATE, [
            $this->row('888/PDT.G/2026/PN.TGT', time: '14:00'),
        ]);

        $this->assertSame($existing->id, SippSchedule::query()->sole()->id);
        $this->assertSame('14:00', $existing->fresh()->hearing_time);
    }

    public function test_identical_case_variants_collapse_and_legacy_repair_converges(): void
    {
        $migration = require database_path('migrations/2026_10_22_000001_enforce_sipp_schedule_case_date_unique.php');
        $migration->down();
        $this->seedRow('888/Pdt.G/2026/PN.Tgt', externalId: 'legacy-lower');
        $this->seedRow('888/PDT.G/2026/PN.TGT', externalId: 'legacy-upper');

        $result = $this->repository()->reconcileDate(self::DATE, [
            $this->row('888/Pdt.G/2026/PN.Tgt'),
            $this->row('888/PDT.G/2026/PN.TGT'),
        ]);

        $this->assertSame(['rows_upserted' => 1, 'rows_deactivated' => 1], $result);
        $migration->up();
        $this->artisan('sipp:schedule-duplicates')->assertSuccessful();
        $this->assertDatabaseCount('sipp_schedules', 1);
    }

    public function test_conflicting_case_variants_are_rejected_without_deletion(): void
    {
        $existing = $this->seedRow('999/Pdt.G/2026/PN.Tgt');

        try {
            $this->repository()->reconcileDate(self::DATE, [
                $this->row('888/Pdt.G/2026/PN.Tgt', time: '09:00'),
                $this->row('888/PDT.G/2026/PN.TGT', time: '14:00'),
            ]);
            $this->fail('Conflicting capitalization variants must not be treated as separate hearings.');
        } catch (\InvalidArgumentException) {
            $this->assertSame($existing->id, SippSchedule::query()->sole()->id);
        }
    }
}
