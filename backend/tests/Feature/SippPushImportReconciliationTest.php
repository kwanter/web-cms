<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\IntegrationRunStatus;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use App\Models\User;
use App\Support\SippPushToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * Push-import reconciliation at the HTTP seam.
 *
 * The push runner is a dumb pipe: whatever external_id it sends must be
 * recomputed server-side from the natural key (case_number + hearing_date), and
 * the payload must stay inside the declared `dates` scope. Pushes reconcile
 * inside the shared `sipp-sync` lock, hard-delete stale rows for covered dates,
 * and roll every write back when any part of the payload is rejected.
 */
class SippPushImportReconciliationTest extends TestCase
{
    use RefreshDatabase;

    private const DATE = '2026-10-15';

    private const OTHER_DATE = '2026-10-16';

    private function adminToken(): string
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        return $admin->createToken('office-sync', SippPushToken::abilities())->plainTextToken;
    }

    /**
     * @return array<string, mixed>
     */
    private function row(
        string $caseNumber,
        string $date = self::DATE,
        string $time = '09:00',
        string $agenda = 'Sidang Pertama',
        string $externalId = 'client-supplied-id',
    ): array {
        return [
            'external_id' => $externalId,
            'hearing_date' => $date,
            'hearing_time' => $time,
            'case_number' => $caseNumber,
            'agenda' => $agenda,
            'courtroom' => 'Ruang 1',
            'parties_summary' => null,
            'source_url' => 'https://sipp.test/api/v1/jadwal-sidang',
        ];
    }

    private function seedRow(
        string $caseNumber,
        string $date = self::DATE,
        bool $active = true,
    ): SippSchedule {
        return SippSchedule::query()->create([
            'external_id' => sha1(trim($caseNumber).'|'.$date),
            'hearing_date' => $date,
            'hearing_time' => '08:00',
            'case_number' => $caseNumber,
            'agenda' => 'Baris lama',
            'source_url' => 'https://sipp.test/seeded',
            'is_active' => $active,
            'deactivated_at' => $active ? null : now()->subHour(),
        ]);
    }

    public function test_client_supplied_external_id_is_canonicalized_to_case_and_date(): void
    {
        $token = $this->adminToken();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'operation' => 'push_import',
                'dates' => [self::DATE],
                'rows' => [$this->row('  11/Pdt/2026/PN.Tgt  ', self::DATE, '09:00', 'Sidang Pertama', 'stale-client-hash')],
            ])
            ->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('rows_upserted', 1);

        $this->assertSame(1, SippSchedule::query()->count());
        $this->assertSame(
            sha1('11/Pdt/2026/PN.Tgt|'.self::DATE),
            SippSchedule::query()->sole()->external_id,
            'The server must recompute external_id from the trimmed case number and hearing date.',
        );
    }

    public function test_repeated_push_with_new_time_and_agenda_updates_the_same_row(): void
    {
        $token = $this->adminToken();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => [self::DATE],
                'rows' => [$this->row('22/Pid.B/2026/PN.Tgt', self::DATE, '09:00', 'Sidang Pertama')],
            ])
            ->assertOk();

        $originalId = SippSchedule::query()->sole()->getKey();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => [self::DATE],
                'rows' => [$this->row('22/Pid.B/2026/PN.Tgt', self::DATE, '14:30', 'Tuntutan', 'another-client-id')],
            ])
            ->assertOk()
            ->assertJsonPath('rows_upserted', 1)
            ->assertJsonPath('rows_deactivated', 0);

        $this->assertSame(1, SippSchedule::query()->count());
        $row = SippSchedule::query()->sole();
        $this->assertSame($originalId, $row->getKey());
        $this->assertSame('14:30', $row->hearing_time);
        $this->assertSame('Tuntutan', $row->agenda);
    }

    public function test_declared_deletion_count_counts_hard_deleted_rows_for_covered_dates(): void
    {
        $token = $this->adminToken();
        $activeStale = $this->seedRow('111/Pdt.G/2026/PN.Tgt', self::DATE, true);
        $inactiveStale = $this->seedRow('222/Pdt.G/2026/PN.Tgt', self::DATE, false);
        $otherDate = $this->seedRow('333/Pdt.G/2026/PN.Tgt', self::OTHER_DATE, true);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => [self::DATE],
                'rows' => [$this->row('444/Pdt.G/2026/PN.Tgt')],
            ])
            ->assertOk()
            ->assertJsonPath('rows_upserted', 1)
            ->assertJsonPath('rows_deactivated', 2);

        $this->assertDatabaseMissing('sipp_schedules', ['id' => $activeStale->getKey()]);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $inactiveStale->getKey()]);
        $this->assertDatabaseHas('sipp_schedules', ['id' => $otherDate->getKey()]);
    }

    public function test_push_rows_outside_the_declared_dates_are_rejected_before_any_write(): void
    {
        $token = $this->adminToken();
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => [self::DATE],
                'rows' => [$this->row('666/Pdt.G/2026/PN.Tgt', self::OTHER_DATE)],
            ])
            ->assertStatus(422);

        $this->assertSame(1, SippSchedule::query()->count(), 'An out-of-scope push must not write any row.');
        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->getKey()]);
        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_push_is_rejected_with_409_while_the_sync_lock_is_held(): void
    {
        $token = $this->adminToken();
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        $held = Cache::lock('sipp-sync', 600);
        $this->assertTrue($held->get());

        try {
            $this->withHeader('Authorization', "Bearer {$token}")
                ->postJson('/api/v1/admin/sipp-schedules/import', [
                    'dates' => [self::DATE],
                    'rows' => [$this->row('444/Pdt.G/2026/PN.Tgt')],
                ])
                ->assertStatus(409);
        } finally {
            $held->release();
        }

        $this->assertSame(1, SippSchedule::query()->count());
        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->getKey()]);
        $this->assertSame(0, SippSchedule::query()->where('case_number', '444/Pdt.G/2026/PN.Tgt')->count());
    }

    public function test_a_rejected_payload_rolls_back_writes_for_the_earlier_dates(): void
    {
        $token = $this->adminToken();
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        // Date 1 is perfectly valid; date 2 carries two rows that share the
        // natural key but disagree on time, so it must be rejected. Nothing may
        // survive the rejection — including date 1's upsert and the hard
        // deletion of date 1's stale row.
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => [self::DATE, self::OTHER_DATE],
                'rows' => [
                    $this->row('444/Pdt.G/2026/PN.Tgt', self::DATE),
                    $this->row('555/Pdt.G/2026/PN.Tgt', self::OTHER_DATE, '09:00', 'Sidang Pertama'),
                    $this->row('555/Pdt.G/2026/PN.Tgt', self::OTHER_DATE, '13:00', 'Putusan'),
                ],
            ])
            ->assertStatus(422);

        $this->assertSame(1, SippSchedule::query()->count(), 'Rejected pushes must be fully rolled back.');
        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->getKey()]);
        $this->assertSame(0, SippSchedule::query()->where('case_number', '444/Pdt.G/2026/PN.Tgt')->count());
        $this->assertSame(0, SippSchedule::query()->where('case_number', '555/Pdt.G/2026/PN.Tgt')->count());
    }

    public function test_storage_failure_on_a_later_date_rolls_back_the_entire_push(): void
    {
        $token = $this->adminToken();
        $sentinel = $this->seedRow('999/Pdt.G/2026/PN.Tgt');
        $collision = $this->seedRow('777/Pdt.G/2026/PN.Tgt', '2026-10-17');
        $collision->update(['external_id' => sha1('555/Pdt.G/2026/PN.Tgt|'.self::OTHER_DATE)]);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => [self::DATE, self::OTHER_DATE],
                'rows' => [
                    $this->row('444/Pdt.G/2026/PN.Tgt'),
                    $this->row('555/Pdt.G/2026/PN.Tgt', self::OTHER_DATE),
                ],
            ])
            ->assertStatus(500);

        $this->assertDatabaseCount('sipp_schedules', 2);
        $this->assertDatabaseHas('sipp_schedules', ['id' => $sentinel->id]);
        $this->assertDatabaseHas('sipp_schedules', ['id' => $collision->id]);
        $this->assertDatabaseMissing('sipp_schedules', ['case_number' => '444/Pdt.G/2026/PN.Tgt']);
        $this->assertSame(IntegrationRunStatus::Failed, IntegrationRun::query()->sole()->status);
        $this->assertTrue(Cache::lock('sipp-sync', 600)->get(), 'The failed push must release its lock.');
    }
}
