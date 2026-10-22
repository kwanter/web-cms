<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use App\Services\Integrations\SippSyncService;
use App\Services\Integrations\SippSyncSummary;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * `sipp:push` runs on an office-LAN machine: it fetches SIPP locally (the
 * hosting cannot reach it) and posts the result to the production import
 * endpoints. `sipp:push-token` issues the Sanctum token that authorises it.
 */
class SippPushCommandTest extends TestCase
{
    use RefreshDatabase;

    private const TARGET = 'https://1.1.1.1/prod';

    private const SIPP_API = 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.url' => 'https://api.pn-tanahgrogot.go.id',
            'services.cms_api_url' => 'https://api.admin.pn-tanahgrogot.go.id',
        ]);

        foreach ([
            'sipp_api_url' => self::SIPP_API,
            'sipp_schedule_url' => 'https://1.1.1.1/sipp-base/list_jadwal_sidang',
        ] as $key => $value) {
            Setting::query()->updateOrCreate(
                ['key' => $key],
                ['group' => 'integrations', 'value' => $value, 'is_public' => true],
            );
        }

        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'sipp_test_key', 'is_public' => false],
        );
    }

    private function fakeSippAndTarget(): void
    {
        Http::fake(function (Request $request) {
            $url = $request->url();

            if (str_contains($url, 'sipp-api/api/v1/jadwal-sidang')) {
                return Http::response([
                    'status' => true,
                    'meta' => ['total_pages' => 1, 'total' => 1, 'page' => 1, 'per_page' => 50],
                    'data' => [[
                        'no_perkara' => '11/Pdt/2026/PN.Tgt',
                        'tanggal' => $request['tanggal'],
                        'jam_mulai' => '09:00:00',
                        'agenda' => 'Sidang Pertama',
                        'ruangan' => 'Ruang 1',
                        'pihak_dipublikasikan' => false,
                        'pihak' => null,
                    ]],
                ]);
            }

            if (str_contains($url, 'sipp-api/api/v1/statistik-perkara')) {
                return Http::response([
                    'status' => true,
                    'data' => [[
                        'klasifikasi' => 1,
                        'nama' => 'Gugatan',
                        'sisa_bulan_lalu' => 1,
                        'masuk' => 2,
                        'putus' => 3,
                        'putus_sudah_minutasi' => 3,
                        'belum_minutasi' => 0,
                        'sisa' => 0,
                        'disuppress' => false,
                    ]],
                ]);
            }

            if (str_contains($url, '/prod/api/v1/admin/sipp-schedules/import')) {
                return Http::response(['status' => 'success', 'rows_upserted' => 1, 'rows_deactivated' => 0], 200);
            }

            if (str_contains($url, '/prod/api/v1/admin/case-statistics/import')) {
                return Http::response(['status' => 'success', 'rows_upserted' => 1], 200);
            }

            return Http::response('unexpected', 500);
        });
    }

    public function test_push_syncs_locally_and_posts_to_production(): void
    {
        $this->fakeSippAndTarget();

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--month' => '10',
            '--year' => '2026',
        ])->assertSuccessful();

        // Schedules payload reached production with the bearer token.
        Http::assertSent(function (Request $request) {
            if (! str_contains($request->url(), '/prod/api/v1/admin/sipp-schedules/import')) {
                return false;
            }

            return $request->hasHeader('Authorization', 'Bearer test-token')
                && collect($request->data()['rows'] ?? [])->contains(
                    fn (array $row): bool => ($row['case_number'] ?? null) === '11/Pdt/2026/PN.Tgt'
                );
        });

        // Statistics payload reached production for the requested period.
        Http::assertSent(function (Request $request) {
            if (! str_contains($request->url(), '/prod/api/v1/admin/case-statistics/import')) {
                return false;
            }

            return ($request->data()['period'] ?? null) === '2026-10'
                && collect($request->data()['rows'] ?? [])->contains(
                    fn (array $row): bool => ($row['classification'] ?? null) === 'Gugatan'
                );
        });
    }

    public function test_push_can_skip_statistics(): void
    {
        $this->fakeSippAndTarget();

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--skip-statistics' => true,
        ])->assertSuccessful();

        Http::assertNotSent(fn (Request $request) => str_contains($request->url(), 'case-statistics/import'));
    }

    public function test_push_fails_without_a_token(): void
    {
        $this->fakeSippAndTarget();

        $this->artisan('sipp:push', ['--target' => self::TARGET])
            ->expectsOutputToContain('token')
            ->assertFailed();
    }

    public function test_push_reports_a_rejected_target(): void
    {
        Http::fake(function (Request $request) {
            if (str_contains($request->url(), 'sipp-api/api/v1/jadwal-sidang')) {
                return Http::response(['status' => true, 'meta' => ['total_pages' => 0, 'total' => 0, 'page' => 1, 'per_page' => 50], 'data' => []]);
            }

            return Http::response(['message' => 'Unauthenticated.'], 401);
        });

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'bad-token',
            '--skip-statistics' => true,
        ])->assertFailed();
    }

    public function test_push_token_command_issues_a_sanctum_token(): void
    {
        $admin = User::factory()->create([
            'nip' => '198710102010011001',
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->artisan('sipp:push-token', ['nip' => '198710102010011001'])
            ->expectsOutputToContain('--target=https://api.admin.pn-tanahgrogot.go.id')
            ->assertSuccessful();

        $this->assertSame(1, $admin->tokens()->count());
    }

    public function test_push_token_command_rejects_an_unknown_nip(): void
    {
        $this->artisan('sipp:push-token', ['nip' => '000000000000000000'])
            ->assertFailed();
    }

    public function test_push_accepts_and_persists_the_sipp_api_key(): void
    {
        // A fresh runner has no dashboard: the key must be settable here.
        Setting::query()->where('key', 'sipp_api_key')->update(['value' => '']);

        $this->fakeSippAndTarget();

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--sipp-api-key' => 'sipp_runner_key',
            '--skip-statistics' => true,
        ])->assertSuccessful();

        $this->assertSame(
            'sipp_runner_key',
            Setting::query()->where('key', 'sipp_api_key')->value('value'),
        );

        // The API path was used (key accepted), not the HTML scrape.
        Http::assertSent(fn (Request $request) => str_contains($request->url(), 'sipp-api/api/v1/jadwal-sidang')
            && $request->hasHeader('X-API-KEY', 'sipp_runner_key'));
    }

    public function test_default_runner_target_comes_from_cms_api_url(): void
    {
        $this->mock(SippSyncService::class)
            ->shouldReceive('syncRollingWindow')->once()
            ->andReturn(new SippSyncSummary('success', successfulDates: [now()->toDateString()]));
        // Stop before DNS/network while proving the resolved endpoint reaches
        // the sending path. Reverting the default to public APP_URL fails here.
        Http::shouldReceive('timeout')->with(120)->once()
            ->andThrow(new \RuntimeException('fixture transport stopped'));

        $this->artisan('sipp:push', [
            '--token' => 'test-token',
            '--skip-statistics' => true,
        ])->expectsOutputToContain('Gagal mengirim ke https://api.admin.pn-tanahgrogot.go.id/api/v1/admin/sipp-schedules/import: fixture transport stopped')
            ->assertFailed();
    }

    public function test_missing_default_target_fails_before_sync_or_network(): void
    {
        config(['services.cms_api_url' => null]);
        Http::fake();

        $this->artisan('sipp:push', ['--token' => 'test-token'])
            ->expectsOutputToContain('CMS_API_URL')
            ->assertFailed();

        Http::assertNothingSent();
        $this->assertDatabaseCount('integration_runs', 0);
    }

    public function test_token_issuer_rejects_missing_target_before_creating_a_token(): void
    {
        config(['services.cms_api_url' => null]);
        $admin = User::factory()->create(['nip' => '198710102010011002', 'role' => 'admin_it', 'is_active' => true]);

        $this->artisan('sipp:push-token', ['nip' => $admin->nip])
            ->expectsOutputToContain('CMS_API_URL')
            ->assertFailed();

        $this->assertSame(0, $admin->tokens()->count());
    }

    public function test_local_sync_rows_are_staged_before_pushing(): void
    {
        $this->fakeSippAndTarget();

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--month' => '10',
            '--year' => '2026',
        ])->assertSuccessful();

        // The local database staged the fetched rows (same pipeline as a
        // local sync), which is what the payload is built from.
        $this->assertDatabaseHas('sipp_schedules', ['case_number' => '11/Pdt/2026/PN.Tgt']);
        $this->assertDatabaseHas('case_statistics', ['period' => '2026-10', 'classification' => 'Gugatan']);
    }
}
