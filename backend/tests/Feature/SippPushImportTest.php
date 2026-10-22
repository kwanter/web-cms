<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CaseStatistic;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * Push-import endpoints: an office-LAN machine fetches SIPP (which the
 * hosting cannot reach) and POSTs the result to production. Semantics must
 * match the local SIPP sync: upsert + bump last_seen_at, deactivate rows the
 * confident fetch no longer returns, record an IntegrationRun, and bust the
 * public caches.
 */
class SippPushImportTest extends TestCase
{
    use RefreshDatabase;

    private function adminToken(): string
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        return $admin->createToken('office-sync')->plainTextToken;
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

        $this->withHeader('Authorization', 'Bearer '.$staff->createToken('staff')->plainTextToken)
            ->postJson('/api/v1/admin/sipp-schedules/import', $this->schedulePayload())
            ->assertStatus(403);
    }

    public function test_statistics_push_import_upserts_and_records_a_run(): void
    {
        $token = $this->adminToken();

        Cache::put('homepage:payload', ['stale' => true], now()->addHour());

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', [
                'period' => '2026-10',
                'rows' => [[
                    'case_type' => 'perdata',
                    'classification' => 'Gugatan',
                    'sisa_bulan_lalu' => 3,
                    'perkara_masuk' => 4,
                    'putus' => 2,
                    'minutasi' => 2,
                    'belum_minutasi' => 0,
                    'sisa' => 5,
                ]],
            ])
            ->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('rows_upserted', 1);

        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-10',
            'case_type' => 'perdata',
            'classification' => 'Gugatan',
            'sisa' => 5,
        ]);

        $this->assertDatabaseHas('integration_runs', [
            'integration_name' => 'sipp_stats',
            'status' => 'success',
        ]);
        $this->assertFalse(Cache::has('homepage:payload'));

        // Re-push updates in place instead of duplicating.
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', [
                'period' => '2026-10',
                'rows' => [[
                    'case_type' => 'perdata',
                    'classification' => 'Gugatan',
                    'sisa_bulan_lalu' => 3,
                    'perkara_masuk' => 9,
                    'putus' => 2,
                    'minutasi' => 2,
                    'belum_minutasi' => 0,
                    'sisa' => 10,
                ]],
            ])
            ->assertOk();

        $this->assertSame(1, CaseStatistic::query()->where('period', '2026-10')->count());
        $this->assertSame(9, (int) CaseStatistic::query()->where('period', '2026-10')->value('perkara_masuk'));
    }

    public function test_statistics_push_import_validates_case_type(): void
    {
        $token = $this->adminToken();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', [
                'period' => '2026-10',
                'rows' => [['case_type' => 'pidana_anak', 'classification' => 'X']],
            ])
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

        foreach ([
            '/api/v1/admin/sipp-schedules/import',
            '/api/v1/admin/case-statistics/import',
        ] as $uri) {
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
