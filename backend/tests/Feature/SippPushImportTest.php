<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CaseStatistic;
use App\Models\IntegrationRun;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\User;
use App\Support\SippPushToken;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * Push-import endpoints: an office-LAN machine fetches SIPP (which the
 * hosting cannot reach) and POSTs the result to production. Schedules push a
 * rolling window (upsert + bump last_seen_at, deactivate rows the confident
 * fetch no longer returns); statistics push a versioned complete snapshot
 * that atomically replaces the requested period only. Both record an
 * IntegrationRun and bust the public caches.
 */
class SippPushImportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sipp_statistics.published_ids' => [33, 34],
            'sipp_statistics.suppressed_ids' => [118],
        ]);
    }

    private function adminToken(): string
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        return $admin->createToken('office-sync', SippPushToken::abilities())->plainTextToken;
    }

    private function schedulePayload(string $date = '2026-10-15'): array
    {
        return [
            'operation' => 'rolling_window',
            'dates' => [$date],
            'rows' => [[
                'external_id' => 'push-row-1',
                'hearing_date' => $date,
                'hearing_time' => '09:00',
                'case_number' => '11/Pdt/2026/PN.Tgt',
                'agenda' => 'Sidang Pertama',
                'courtroom' => 'Ruang 1',
                'parties_summary' => 'Pihak: A',
                'source_url' => 'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang',
            ]],
        ];
    }

    public function test_push_import_upserts_rows_and_hard_deletes_missing_ones(): void
    {
        $token = $this->adminToken();

        $stale = SippSchedule::query()->create([
            'external_id' => 'stale-row',
            'hearing_date' => '2026-10-15',
            'hearing_time' => '08:00',
            'case_number' => '99/Lama/2026/PN.Tgt',
            'source_url' => 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang',
            'is_active' => true,
        ]);

        Cache::put('homepage:payload', ['stale' => true], now()->addHour());

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', $this->schedulePayload())
            ->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('rows_upserted', 1)
            ->assertJsonPath('rows_deactivated', 1);

        $this->assertDatabaseHas('sipp_schedules', [
            'external_id' => sha1('11/Pdt/2026/PN.Tgt|2026-10-15'),
            'case_number' => '11/Pdt/2026/PN.Tgt',
            'is_active' => true,
        ]);
        $this->assertNotNull(SippSchedule::query()->where('case_number', '11/Pdt/2026/PN.Tgt')->value('last_seen_at'));

        $this->assertNull(
            SippSchedule::query()->find($stale->getKey()),
            'Rows the pushed payload does not contain are hard deleted for the covered dates.',
        );

        $this->assertDatabaseHas('integration_runs', [
            'integration_name' => 'sipp',
            'status' => 'success',
        ]);
        $this->assertFalse(Cache::has('homepage:payload'), 'Push import must bust public caches.');
    }

    public function test_push_import_validates_rows(): void
    {
        $token = $this->adminToken();

        $payload = $this->schedulePayload();
        unset($payload['rows'][0]['external_id']);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['rows.0.external_id']);
    }

    public function test_push_import_requires_an_admin_token(): void
    {
        $this->postJson('/api/v1/admin/sipp-schedules/import', $this->schedulePayload())
            ->assertStatus(401);

        $staff = User::factory()->create([
            'role' => 'staff_humas',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->withHeader('Authorization', 'Bearer '.$staff->createToken('staff', SippPushToken::abilities())->plainTextToken)
            ->postJson('/api/v1/admin/sipp-schedules/import', $this->schedulePayload())
            ->assertStatus(403);
    }

    /**
     * Versioned complete-snapshot contract: a payload without the exact
     * `snapshot` marker is an old producer and must never reconcile (delete)
     * anything. Rows are keyed by the source classification ID because SIPP
     * labels duplicate across distinct IDs (33/34).
     */
    private function snapshotPayload(string $period = '2026-10', ?array $rows = null): array
    {
        $rows ??= [
            [
                'case_type' => 'perdata',
                'classification' => 'Lain-lain',
                'sipp_classification_id' => 33,
                'sisa_bulan_lalu' => 1,
                'perkara_masuk' => 2,
                'putus' => 1,
                'minutasi' => 1,
                'belum_minutasi' => 0,
                'sisa' => 1,
            ],
            [
                'case_type' => 'perdata',
                'classification' => 'Lain-lain',
                'sipp_classification_id' => 34,
                'sisa_bulan_lalu' => 0,
                'perkara_masuk' => 3,
                'putus' => 2,
                'minutasi' => 2,
                'belum_minutasi' => 1,
                'sisa' => 0,
            ],
        ];

        return [
            'snapshot' => 'sipp-statistics-snapshot/v1',
            'period' => $period,
            'total_sisa' => array_sum(array_column($rows, 'sisa')),
            'rows' => $rows,
        ];
    }

    /** Legacy/manual row: no source classification ID, name-keyed. */
    private function legacyRow(string $period, string $classification, int $sisa): CaseStatistic
    {
        return CaseStatistic::query()->create([
            'period' => $period,
            'case_type' => 'perdata',
            'classification' => $classification,
            'sisa_bulan_lalu' => 0,
            'perkara_masuk' => 0,
            'putus' => 0,
            'minutasi' => 0,
            'belum_minutasi' => 0,
            'sisa' => $sisa,
        ]);
    }

    public function test_snapshot_import_reconciles_the_period_atomically(): void
    {
        $token = $this->adminToken();

        $staleManual = $this->legacyRow('2026-10', 'Manual lama', 7);
        $previousPeriod = $this->legacyRow('2026-09', 'Gugatan', 4);

        Cache::put('homepage:payload', ['stale' => true], now()->addHour());

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload())
            ->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('rows_reconciled', 2);

        // The reconciled period holds exactly the snapshot rows, identified
        // by source ID — the duplicated label alone cannot distinguish them —
        // and the stale manual row inside the period is gone.
        $remaining = CaseStatistic::query()
            ->where('period', '2026-10')
            ->orderBy('sipp_classification_id')
            ->get();

        $this->assertSame([33, 34], $remaining->pluck('sipp_classification_id')->all());
        $this->assertSame(['Lain-lain', 'Lain-lain'], $remaining->pluck('classification')->all());
        $this->assertFalse($remaining->pluck('id')->contains($staleManual->getKey()));
        $this->assertSame(3, (int) $remaining->firstWhere('sipp_classification_id', 34)->perkara_masuk);

        // No collateral damage outside the requested period.
        $this->assertDatabaseHas('case_statistics', [
            'id' => $previousPeriod->getKey(),
            'period' => '2026-09',
            'classification' => 'Gugatan',
            'sisa' => 4,
        ]);
        $this->assertSame(1, CaseStatistic::query()->where('period', '2026-09')->count());

        $this->assertDatabaseHas('integration_runs', [
            'integration_name' => 'sipp_stats',
            'status' => 'success',
        ]);
        $this->assertFalse(Cache::has('homepage:payload'), 'Snapshot import must bust public caches.');
    }

    public function test_snapshot_import_advances_the_public_period_after_success(): void
    {
        $token = $this->adminToken();
        $setting = Setting::query()->create([
            'key' => 'active_case_period',
            'group' => 'chrome',
            'value' => '2026-10',
            'is_public' => true,
        ]);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload('2026-11'))
            ->assertOk();

        $this->assertSame('2026-11', $setting->fresh()->value);
        $this->assertSame('2026-11', Setting::publicMap()->get('active_case_period'));
        $this->assertDatabaseHas('case_statistics', ['period' => '2026-11', 'sipp_classification_id' => 33]);
    }

    public function test_historical_snapshot_does_not_move_the_public_period_backward(): void
    {
        $token = $this->adminToken();
        $setting = Setting::query()->create([
            'key' => 'active_case_period',
            'group' => 'chrome',
            'value' => '2026-11',
            'is_public' => true,
        ]);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload('2026-09'))
            ->assertOk();

        $this->assertSame('2026-11', $setting->fresh()->value);
        $this->assertDatabaseHas('case_statistics', ['period' => '2026-09', 'sipp_classification_id' => 33]);
    }

    public function test_rejected_snapshot_does_not_advance_the_public_period(): void
    {
        $token = $this->adminToken();
        $setting = Setting::query()->create([
            'key' => 'active_case_period',
            'group' => 'chrome',
            'value' => '2026-10',
            'is_public' => true,
        ]);
        $payload = $this->snapshotPayload('2026-11');
        $payload['total_sisa'] = 99;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $payload)
            ->assertUnprocessable();

        $this->assertSame('2026-10', $setting->fresh()->value);
        $this->assertDatabaseMissing('case_statistics', ['period' => '2026-11']);
    }

    public function test_snapshot_import_replaces_the_previous_snapshot_on_repush(): void
    {
        $token = $this->adminToken();

        $payload = $this->snapshotPayload();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $payload)
            ->assertOk();

        $payload['rows'][0] = array_merge($payload['rows'][0], [
            'perkara_masuk' => 9,
            'sisa' => 10,
        ]);
        $payload['total_sisa'] = 10;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $payload)
            ->assertOk()
            ->assertJsonPath('rows_reconciled', 2);

        $remaining = CaseStatistic::query()->where('period', '2026-10')->get();

        $this->assertSame(2, $remaining->count());
        $this->assertSame(9, (int) $remaining->firstWhere('sipp_classification_id', 33)->perkara_masuk);
        $this->assertSame(10, (int) $remaining->firstWhere('sipp_classification_id', 33)->sisa);
    }

    public function test_snapshot_import_rejects_old_format_without_marker_and_modifies_nothing(): void
    {
        $token = $this->adminToken();
        $existing = $this->legacyRow('2026-10', 'Manual lama', 7);

        // An old producer omits the snapshot marker: refuse the request
        // instead of letting an ambiguous payload delete reconciled data.
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', [
                'period' => '2026-10',
                'rows' => [[
                    'case_type' => 'perdata',
                    'classification' => 'Manual lama',
                    'sisa_bulan_lalu' => 0,
                    'perkara_masuk' => 0,
                    'putus' => 0,
                    'minutasi' => 0,
                    'belum_minutasi' => 0,
                    'sisa' => 7,
                ]],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['snapshot']);

        $this->assertDatabaseHas('case_statistics', ['id' => $existing->getKey(), 'sisa' => 7]);
        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_statistics_import_rejects_suppressed_id_without_deleting_rows(): void
    {
        config([
            'sipp_statistics.published_ids' => [33, 34],
            'sipp_statistics.suppressed_ids' => [118],
        ]);
        $token = $this->adminToken();
        $existing = $this->legacyRow('2026-10', 'Manual lama', 7);
        $payload = $this->snapshotPayload();
        $payload['rows'][0]['sipp_classification_id'] = 118;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['rows']);

        $this->assertDatabaseHas('case_statistics', ['id' => $existing->getKey(), 'sisa' => 7]);
        $this->assertDatabaseMissing('case_statistics', ['sipp_classification_id' => 118]);
    }

    public function test_statistics_import_rejects_a_mismatched_total_without_deleting_rows(): void
    {
        $token = $this->adminToken();
        $existing = $this->legacyRow('2026-10', 'Manual lama', 7);
        $payload = $this->snapshotPayload();
        $payload['total_sisa'] = 99;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['total_sisa']);

        $this->assertDatabaseHas('case_statistics', ['id' => $existing->getKey(), 'sisa' => 7]);
    }

    public function test_statistics_import_requires_the_published_total(): void
    {
        $token = $this->adminToken();
        $existing = $this->legacyRow('2026-10', 'Manual lama', 7);
        $payload = $this->snapshotPayload();
        unset($payload['total_sisa']);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['total_sisa']);

        $this->assertDatabaseHas('case_statistics', ['id' => $existing->getKey(), 'sisa' => 7]);
    }

    public function test_snapshot_import_rejects_empty_rows(): void
    {
        $token = $this->adminToken();
        $existing = $this->legacyRow('2026-10', 'Manual lama', 7);

        // An empty snapshot is not a trustworthy "delete everything" signal.
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload(rows: []))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['rows']);

        $this->assertDatabaseHas('case_statistics', ['id' => $existing->getKey(), 'sisa' => 7]);
        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_snapshot_import_rejects_duplicate_classification_ids(): void
    {
        $token = $this->adminToken();
        $existing = $this->legacyRow('2026-10', 'Manual lama', 7);

        $rows = $this->snapshotPayload()['rows'];
        $rows[1]['sipp_classification_id'] = 33;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload(rows: $rows))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['rows']);

        $this->assertDatabaseHas('case_statistics', ['id' => $existing->getKey(), 'sisa' => 7]);
        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_snapshot_import_rejects_missing_or_nonpositive_classification_ids(): void
    {
        $token = $this->adminToken();
        $existing = $this->legacyRow('2026-10', 'Manual lama', 7);

        $missingId = array_values($this->snapshotPayload()['rows']);
        unset($missingId[0]['sipp_classification_id']);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload(rows: $missingId))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['rows.0.sipp_classification_id']);

        $zeroId = $this->snapshotPayload()['rows'];
        $zeroId[0]['sipp_classification_id'] = 0;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload(rows: $zeroId))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['rows.0.sipp_classification_id']);

        $this->assertDatabaseHas('case_statistics', ['id' => $existing->getKey(), 'sisa' => 7]);
        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_snapshot_import_validates_case_type(): void
    {
        $token = $this->adminToken();

        $rows = $this->snapshotPayload()['rows'];
        $rows[0]['case_type'] = 'pidana_anak';

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', $this->snapshotPayload(rows: $rows))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['rows.0.case_type']);
    }

    public function test_run_is_not_recorded_when_validation_fails(): void
    {
        $token = $this->adminToken();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => [], // min:1 fails
                'rows' => [],
            ])
            ->assertStatus(422);

        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_push_import_routes_are_stateless_and_csrf_free(): void
    {
        // The runner is a CLI: it authenticates with a Sanctum token and has no
        // session, so the session/CSRF middleware the rest of the admin API
        // relies on can never be satisfied. Production answered 419 for a valid
        // token while these tests passed, because Laravel skips CSRF under
        // runningUnitTests() — hence an assertion on the middleware stack
        // itself rather than on a response.
        //
        // There is deliberately no behavioural counterpart asserting that a
        // session-authenticated client is rejected: actingAs() injects a user
        // into the `web` guard, which Sanctum checks before the bearer token,
        // so such a test would assert the opposite of the production invariant.
        // Absence of StartSession below is what makes a session impossible.
        $router = app('router');

        foreach (
            [
                '/api/v1/admin/sipp-schedules/import',
                '/api/v1/admin/case-statistics/import',
            ] as $uri
        ) {
            $route = Route::getRoutes()->match(Request::create($uri, 'POST'));

            $declared = $route->gatherMiddleware();
            $resolved = $router->gatherRouteMiddleware($route);

            $this->assertNotContains('web', $declared, "{$uri} must not run the web middleware group.");
            $this->assertNotContains(StartSession::class, $resolved, "{$uri} must not start a session.");
            $this->assertNotContains(ValidateCsrfToken::class, $resolved, "{$uri} must not require a CSRF token.");
            $this->assertContains('auth:sanctum', $declared, "{$uri} must authenticate the Sanctum token.");
            $this->assertContains('admin.role:admin_it', $declared, "{$uri} must stay admin_it-only.");
        }
    }
}
