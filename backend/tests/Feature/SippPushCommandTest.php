<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\IntegrationRun;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\User;
use App\Services\Integrations\SippSyncService;
use App\Services\Integrations\SippSyncSummary;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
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

    private const DATE = '2026-10-15';

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();

        config([
            'app.url' => 'https://api.pn-tanahgrogot.go.id',
            'services.cms_api_url' => 'https://admin-api.pn-tanahgrogot.go.id',
            'sipp_statistics.published_ids' => [1],
            'sipp_statistics.suppressed_ids' => [],
        ]);

        foreach (
            [
                'sipp_api_url' => self::SIPP_API,
                'sipp_schedule_url' => 'https://1.1.1.1/sipp-base/list_jadwal_sidang',
                'sipp_statistics_url' => 'https://1.1.1.1/api_statistik_perkara',
            ] as $key => $value
        ) {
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

    /** @return array<string,mixed> */
    private function dateItem(string $case = '11/Pdt/2026/PN.Tgt', string $time = '09:00:00'): array
    {
        return [
            'no_perkara' => $case,
            'tanggal' => self::DATE,
            'jam_mulai' => $time,
            'agenda' => 'Sidang Pertama',
            'ruangan' => 'Ruang 1',
            'pihak_dipublikasikan' => false,
        ];
    }

    /** @param list<array<string,mixed>> $items */
    private function fakeDate(array $items, ?int $total = null, bool $fail = false): void
    {
        Http::fake([
            '1.1.1.1/sipp-api/*' => Http::response($fail ? [] : [
                'status' => true,
                'data' => $items,
                'meta' => ['total' => $total ?? count($items), 'total_pages' => $items === [] ? 0 : 1, 'page' => 1, 'per_page' => 50],
            ], $fail ? 500 : 200),
            '1.1.1.1/sipp-base/*' => Http::response('', 500),
            '1.1.1.1/prod/*' => Http::response(['status' => 'success', 'rows_upserted' => count($items), 'rows_deactivated' => 0, 'dates' => [self::DATE]], 200),
        ]);
    }

    public function test_date_mode_without_apply_reports_snapshot_without_production_requests(): void
    {
        $this->fakeDate([$this->dateItem()]);
        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => self::DATE])
            ->expectsOutputToContain('Dry run')->expectsOutputToContain(self::DATE)->assertSuccessful();
        Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), '/prod/'));
        $this->assertDatabaseHas('sipp_schedules', ['external_id' => sha1('11/Pdt/2026/PN.Tgt|'.self::DATE)]);
    }

    public function test_date_mode_apply_sends_exact_snapshot_and_no_statistics(): void
    {
        $this->fakeDate([$this->dateItem(), $this->dateItem('22/Pid/2026/PN.Tgt')]);
        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => self::DATE, '--apply' => true])->assertSuccessful();
        Http::assertSent(function (Request $request): bool {
            if ($request->url() !== self::TARGET.'/api/v1/admin/sipp-schedules/import') {
                return false;
            }
            $payload = $request->data();

            return $request->hasHeader('Authorization', 'Bearer test-token')
                && $payload['operation'] === 'single_date_push'
                && $payload['dates'] === [self::DATE]
                && count($payload['rows']) === 2
                && $payload['rows'][0]['case_number'] === '11/Pdt/2026/PN.Tgt'
                && $payload['rows'][0]['hearing_time'] === '09:00'
                && $payload['rows'][0]['source_url'] === self::SIPP_API
                && collect($payload['rows'])->every(fn (array $row): bool => $row['hearing_date'] === self::DATE);
        });
        Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), 'statistik-perkara') || str_contains($request->url(), 'case-statistics'));
        $this->assertDatabaseCount('case_statistics', 0);
    }

    /** @return array<string,array{string}> */
    public static function invalidPushDates(): array
    {
        return [
            'empty' => [''],
            'day first' => ['15-10-2026'],
            'day overflow' => ['2026-02-30'],
            'month overflow' => ['2026-13-01'],
            'partial' => ['2026-10'],
            'trailing data' => ["2026-10-15\n"],
        ];
    }

    #[DataProvider('invalidPushDates')]
    public function test_invalid_date_refuses_before_any_fetch(string $date): void
    {
        Http::fake();
        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => $date])
            ->expectsOutputToContain('Tanggal tidak valid')->assertFailed();
        Http::assertNothingSent();
        $this->assertDatabaseCount('sipp_schedules', 0);
    }

    public function test_apply_without_date_cannot_run_rolling(): void
    {
        Http::fake();
        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--apply' => true])
            ->expectsOutputToContain('--apply')->assertFailed();
        Http::assertNothingSent();
    }

    public function test_date_cannot_be_combined_with_skip_schedules(): void
    {
        Http::fake();
        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => self::DATE, '--skip-schedules' => true])
            ->expectsOutputToContain('--skip-schedules')->assertFailed();
        Http::assertNothingSent();
    }

    /** @return array<string,array{string}> */
    public static function refusedSnapshots(): array
    {
        return ['failed' => ['failed'], 'incomplete' => ['incomplete'], 'conflicting' => ['conflicting'], 'empty' => ['empty']];
    }

    #[DataProvider('refusedSnapshots')]
    public function test_unusable_snapshots_are_never_pushed(string $scenario): void
    {
        $items = match ($scenario) {
            'empty' => [],
            'conflicting' => [$this->dateItem(), $this->dateItem(time: '10:30:00')],
            default => [$this->dateItem()],
        };
        $this->fakeDate($items, total: $scenario === 'incomplete' ? 2 : null, fail: $scenario === 'failed');
        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => self::DATE, '--apply' => true])
            ->expectsOutputToContain('Tidak ada yang dikirim')->assertFailed();
        Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), '/prod/'));
    }

    public function test_date_mode_never_fetches_or_pushes_when_sync_lock_is_held(): void
    {
        $this->fakeDate([$this->dateItem()]);
        IntegrationRun::query()->create(['integration_name' => 'sipp', 'source' => self::SIPP_API, 'status' => 'running', 'started_at' => now()]);
        Cache::lock('sipp-sync', 600)->block(5, function (): void {
            $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => self::DATE, '--apply' => true])
                ->expectsOutputToContain('sedang berjalan')->assertFailed();
        });
        Http::assertNothingSent();
    }

    /** @return array<string,array{int}> */
    public static function rejectedImports(): array
    {
        return ['unauthorized' => [401], 'validation' => [422], 'storage failure' => [500]];
    }

    #[DataProvider('rejectedImports')]
    public function test_date_apply_reports_failure_when_production_rejects_the_import(int $status): void
    {
        Http::fake([
            '1.1.1.1/sipp-api/*' => Http::response([
                'status' => true,
                'data' => [$this->dateItem()],
                'meta' => ['total' => 1, 'total_pages' => 1, 'page' => 1, 'per_page' => 50],
            ]),
            '1.1.1.1/prod/*' => Http::response(['message' => 'Import rejected'], $status),
        ]);

        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => self::DATE, '--apply' => true])
            ->expectsOutputToContain('Produksi menolak payload')->assertFailed();
        Http::assertSent(fn (Request $request): bool => $request->url() === self::TARGET.'/api/v1/admin/sipp-schedules/import'
            && $request->data()['dates'] === [self::DATE]);
        Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), 'case-statistics'));
    }

    public function test_push_uses_validated_source_even_if_staging_changes_before_return(): void
    {
        $this->fakeDate([$this->dateItem()]);
        IntegrationRun::updated(function (): void {
            SippSchedule::query()->whereDate('hearing_date', self::DATE)->update(['agenda' => 'LOCAL CHANGE']);
        });
        $this->artisan('sipp:push', ['--target' => self::TARGET, '--token' => 'test-token', '--date' => self::DATE, '--apply' => true])->assertSuccessful();
        $this->assertSame('LOCAL CHANGE', SippSchedule::query()->whereDate('hearing_date', self::DATE)->value('agenda'));
        Http::assertSent(fn (Request $request): bool => str_contains($request->url(), '/prod/')
            && ($request->data()['rows'][0]['agenda'] ?? null) === 'Sidang Pertama');
    }

    private function fakeSippAndTarget(bool $supportsSnapshot = true, bool $acknowledgesSnapshot = true): void
    {
        Http::fake(function (Request $request) use ($supportsSnapshot, $acknowledgesSnapshot) {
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

            if (str_starts_with($url, 'https://1.1.1.1/api_statistik_perkara')) {
                return Http::response([
                    'status' => true,
                    'meta' => ['periode' => 'bulan', 'tahun' => (int) $request['tahun'], 'bulan' => (int) $request['bulan'], 'klasifikasi' => null, 'total_sisa' => 7],
                    'data' => [[
                        'klasifikasi' => 1,
                        'nama' => 'Gugatan',
                        'sisa_bulan_lalu' => 5,
                        'masuk' => 4,
                        'putus' => 2,
                        'putus_sudah_minutasi' => 2,
                        'belum_minutasi' => 0,
                        'sisa' => 7,
                        'disuppress' => false,
                    ]],
                ]);
            }

            if (str_contains($url, '/prod/api/v1/admin/sipp-schedules/import')) {
                return Http::response(['status' => 'success', 'rows_upserted' => 1, 'rows_deactivated' => 0], 200);
            }

            if (str_contains($url, '/prod/api/v1/admin/case-statistics/import-capabilities')) {
                return $supportsSnapshot
                    ? Http::response(['snapshot' => 'sipp-statistics-snapshot/v1'])
                    : Http::response(['message' => 'Not Found'], 404);
            }

            if (str_contains($url, '/prod/api/v1/admin/case-statistics/import')) {
                return $acknowledgesSnapshot
                    ? Http::response(['status' => 'success', 'snapshot' => 'sipp-statistics-snapshot/v1', 'period' => '2026-10', 'rows_reconciled' => 1], 200)
                    : Http::response(['status' => 'success', 'rows_upserted' => 1], 200);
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

        // Statistics payload reached production for the requested period: the
        // authoritative snapshot contract (marker, period, source IDs).
        Http::assertSent(function (Request $request) {
            if (! str_contains($request->url(), '/prod/api/v1/admin/case-statistics/import')) {
                return false;
            }

            $payload = $request->data();

            return $request->hasHeader('Authorization', 'Bearer test-token')
                && ($payload['snapshot'] ?? null) === 'sipp-statistics-snapshot/v1'
                && ($payload['period'] ?? null) === '2026-10'
                && ($payload['total_sisa'] ?? null) === 7
                && collect($payload['rows'] ?? [])->contains(
                    fn (array $row): bool => ($row['classification'] ?? null) === 'Gugatan'
                        && ($row['sipp_classification_id'] ?? null) === 1
                        && ($row['sisa'] ?? null) === 7
                );
        });
    }

    public function test_statistics_push_sends_the_exact_snapshot_and_never_stale_staging_rows(): void
    {
        $this->fakeSippAndTarget();
        DB::table('case_statistics')->insert([
            'period' => '2026-10',
            'case_type' => 'perdata',
            'classification' => 'STALE LOCAL ROW',
            'sisa' => 55,
            'sipp_classification_id' => null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--skip-schedules' => true,
            '--month' => '10',
            '--year' => '2026',
        ])->assertSuccessful();

        // Payload is exactly the source snapshot: one published row, no
        // staging leftovers resent.
        Http::assertSent(function (Request $request): bool {
            if (! str_contains($request->url(), '/prod/api/v1/admin/case-statistics/import')) {
                return false;
            }

            $payload = $request->data();

            return ($payload['snapshot'] ?? null) === 'sipp-statistics-snapshot/v1'
                && count($payload['rows']) === 1
                && $payload['rows'][0]['classification'] === 'Gugatan'
                && $payload['rows'][0]['sipp_classification_id'] === 1;
        });
        // Staging itself was reconciled to the snapshot for the period.
        $this->assertDatabaseMissing('case_statistics', ['classification' => 'STALE LOCAL ROW']);
        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-10',
            'classification' => 'Gugatan',
            'sipp_classification_id' => 1,
        ]);
    }

    public function test_statistics_push_fails_closed_when_the_source_snapshot_is_unavailable(): void
    {
        Http::fake(function (Request $request) {
            if (str_contains($request->url(), 'case-statistics/import-capabilities')) {
                return Http::response(['snapshot' => 'sipp-statistics-snapshot/v1']);
            }

            if (str_starts_with($request->url(), 'https://1.1.1.1/api_statistik_perkara')) {
                return Http::response('<html><body>404</body></html>', 404);
            }

            return Http::response('unexpected', 500);
        });

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--skip-schedules' => true,
            '--month' => '10',
            '--year' => '2026',
        ])->expectsOutputToContain('Tidak ada yang dikirim')->assertFailed();

        Http::assertNotSent(fn (Request $request): bool => $request->method() === 'POST'
            && str_contains($request->url(), 'case-statistics/import'));
        $this->assertDatabaseCount('case_statistics', 0);
    }

    public function test_statistics_push_refuses_legacy_receiver_before_posting(): void
    {
        $this->fakeSippAndTarget(supportsSnapshot: false);

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--skip-schedules' => true,
            '--month' => '10',
            '--year' => '2026',
        ])->expectsOutputToContain('tidak mendukung snapshot')->assertFailed();

        Http::assertSent(fn (Request $request): bool => $request->method() === 'GET'
            && str_contains($request->url(), 'case-statistics/import-capabilities'));
        Http::assertNotSent(fn (Request $request): bool => $request->method() === 'POST'
            && str_contains($request->url(), 'case-statistics/import'));
    }

    public function test_statistics_push_rejects_a_legacy_success_response(): void
    {
        $this->fakeSippAndTarget(acknowledgesSnapshot: false);

        $this->artisan('sipp:push', [
            '--target' => self::TARGET,
            '--token' => 'test-token',
            '--skip-schedules' => true,
            '--month' => '10',
            '--year' => '2026',
        ])->expectsOutputToContain('status perubahan belum dapat dipastikan')->assertFailed();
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
            ->expectsOutputToContain('--target=https://admin-api.pn-tanahgrogot.go.id')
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
        ])->expectsOutputToContain('Gagal mengirim ke https://admin-api.pn-tanahgrogot.go.id/api/v1/admin/sipp-schedules/import: fixture transport stopped')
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
