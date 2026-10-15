<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CaseStatistic;
use App\Models\Setting;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * When sipp_api_key is configured, statistics sync reads the SIPP web's JSON
 * API (api/v1/statistik-perkara) instead of POSTing the dashboard form; the
 * HTML scrape stays as the fallback and as the no-key path. Suppressed
 * classifications (e.g. Pidana Anak) must never reach case_statistics.
 */
class SippApiStatisticsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Setting::query()->updateOrCreate(
            ['key' => 'sipp_schedule_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/list_jadwal_sidang', 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang', 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'sipp_test_key', 'is_public' => false],
        );
    }

    private function apiPayload(): array
    {
        return [
            'status' => true,
            'meta' => ['tahun' => 2026, 'bulan' => 7, 'total_sisa' => 9],
            'data' => [
                [
                    'klasifikasi' => 1,
                    'nama' => 'Gugatan',
                    'sisa_bulan_lalu' => 12,
                    'masuk' => 3,
                    'putus' => 4,
                    'putus_sudah_minutasi' => 2,
                    'belum_minutasi' => 1,
                    'sisa' => 8,
                    'disuppress' => false,
                ],
                [
                    'klasifikasi' => 111,
                    'nama' => 'Penipuan',
                    'sisa_bulan_lalu' => 2,
                    'masuk' => 5,
                    'putus' => 1,
                    'putus_sudah_minutasi' => 1,
                    'belum_minutasi' => 0,
                    'sisa' => 6,
                    'disuppress' => false,
                ],
                [
                    'klasifikasi' => 118,
                    'nama' => 'Pidana Anak',
                    'sisa_bulan_lalu' => null,
                    'masuk' => null,
                    'putus' => null,
                    'putus_sudah_minutasi' => null,
                    'belum_minutasi' => null,
                    'sisa' => null,
                    'disuppress' => true,
                ],
            ],
        ];
    }

    public function test_statistics_sync_uses_the_data_api_when_a_key_is_configured(): void
    {
        Http::fake([
            'https://1.1.1.1/sipp-api/api/v1/statistik-perkara*' => Http::response($this->apiPayload()),
        ]);

        $this->artisan('sync:sipp-statistics', ['--month' => '07', '--year' => '2026'])
            ->assertSuccessful();

        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-07',
            'case_type' => 'perdata',
            'classification' => 'Gugatan',
            'sisa_bulan_lalu' => 12,
            'perkara_masuk' => 3,
            'sisa' => 8,
        ]);
        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-07',
            'case_type' => 'pidana',
            'classification' => 'Penipuan',
        ]);

        // Deny-by-default: suppressed classifications are never stored.
        $this->assertDatabaseMissing('case_statistics', ['classification' => 'Pidana Anak']);
        $this->assertSame(2, CaseStatistic::query()->where('period', '2026-07')->count());
    }

    public function test_statistics_sync_falls_back_to_html_when_the_api_fails(): void
    {
        Http::fake([
            'https://1.1.1.1/sipp-api/*' => Http::response('<html>403 flood protection</html>', 403),
            'https://1.1.1.1/statistik_perkara' => Http::response(<<<'HTML'
                <html><body>
                <table id="tablePerkaraAll">
                  <tr><th>No</th><th>Klasifikasi</th><th>Sisa Bulan Lalu</th><th>Perkara Masuk</th><th>Putus</th><th>Minutasi</th><th>Belum Minutasi</th><th>Sisa</th></tr>
                  <tr><td>1</td><td>Gugatan</td><td>7</td><td>2</td><td>1</td><td>1</td><td>0</td><td>6</td></tr>
                </table>
                </body></html>
                HTML),
        ]);

        $count = app(SippSyncService::class)->syncStatistics('07', '2026');

        $this->assertSame(1, $count);
        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-07',
            'case_type' => 'perdata',
            'classification' => 'Gugatan',
            'sisa' => 6,
        ]);
    }

    public function test_statistics_scrape_failure_carries_a_host_diagnostic(): void
    {
        // API fails -> falls back to scraping an unresolvable host: the thrown
        // error must name the DNS outcome instead of a bare "connection refused".
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_schedule_url'],
            [
                'group' => 'integrations',
                'value' => 'https://sipp-stats-unreachable.example.go.id/list_jadwal_sidang',
                'is_public' => true,
            ],
        );

        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
            $this->fail('Expected the statistics sync to throw.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString(
                'Scrape statistik gagal',
                $exception->getMessage(),
            );
            $this->assertStringContainsString(
                '[DNS lookup for sipp-stats-unreachable.example.go.id returned no addresses]',
                $exception->getMessage(),
            );
        }
    }

    public function test_statistics_sync_scrapes_when_no_api_key_is_configured(): void
    {
        Setting::query()->where('key', 'sipp_api_key')->update(['value' => '']);

        Http::fake([
            'https://1.1.1.1/statistik_perkara' => Http::response(<<<'HTML'
                <html><body>
                <table id="tablePerkaraAll">
                  <tr><th>No</th><th>Klasifikasi</th><th>Sisa Bulan Lalu</th><th>Perkara Masuk</th><th>Putus</th><th>Minutasi</th><th>Belum Minutasi</th><th>Sisa</th></tr>
                  <tr><td>1</td><td>Gugatan</td><td>7</td><td>2</td><td>1</td><td>1</td><td>0</td><td>6</td></tr>
                </table>
                </body></html>
                HTML),
        ]);

        $this->artisan('sync:sipp-statistics', ['--month' => '07', '--year' => '2026'])
            ->assertSuccessful();

        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-07',
            'classification' => 'Gugatan',
        ]);
    }
}
