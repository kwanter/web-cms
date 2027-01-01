<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The scheduled statistics sync (sync:sipp-statistics --auto) must keep the
 * public statistik perkara view on the freshest month the database holds:
 * it syncs the current month and advances active_case_period forward only.
 */
class SippStatisticsAutoSyncTest extends TestCase
{
    use RefreshDatabase;

    private const STATS_URL = 'https://1.1.1.1/api_statistik_perkara';

    protected function setUp(): void
    {
        parent::setUp();

        // Keep the sync month between the March seed and the December pin.
        $this->travelTo(Carbon::create(2026, 6, 15, 12));

        config([
            'sipp_statistics.published_ids' => [1],
            'sipp_statistics.suppressed_ids' => [],
        ]);

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_schedule_url',
            'value' => 'https://1.1.1.1/list_jadwal_sidang',
            'is_public' => true,
        ]);
        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_statistics_url',
            'value' => self::STATS_URL,
            'is_public' => true,
        ]);
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'test-key', 'is_public' => false],
        );
    }

    private function fakeStats(): void
    {
        Http::fake([self::STATS_URL.'*' => fn ($request) => Http::response([
            'status' => true,
            'meta' => [
                'periode' => 'bulan',
                'tahun' => (int) $request['tahun'],
                'bulan' => (int) $request['bulan'],
                'klasifikasi' => null,
                'total_sisa' => 8,
            ],
            'data' => [[
                'klasifikasi' => 1,
                'nama' => 'Gugatan',
                'disuppress' => false,
                'sisa_bulan_lalu' => 12,
                'masuk' => 3,
                'putus' => 4,
                'putus_sudah_minutasi' => 2,
                'belum_minutasi' => 1,
                'sisa' => 8,
            ]],
        ])]);
    }

    private function periodSetting(): Setting
    {
        return Setting::query()->create([
            'group' => 'chrome',
            'key' => 'active_case_period',
            'value' => '2026-03',
            'is_public' => true,
        ]);
    }

    public function test_auto_sync_stores_current_month_and_advances_display_period(): void
    {
        $setting = $this->periodSetting();

        $this->fakeStats();

        $this->artisan('sync:sipp-statistics', ['--auto' => true])
            ->assertSuccessful();

        $currentPeriod = now()->format('Y-m');
        $this->assertDatabaseHas('case_statistics', [
            'period' => $currentPeriod,
            'case_type' => 'perdata',
            'classification' => 'Gugatan',
            'perkara_masuk' => 3,
        ]);
        $this->assertSame($currentPeriod, $setting->fresh()->value);
    }

    public function test_auto_sync_never_moves_the_display_period_backward(): void
    {
        $setting = $this->periodSetting();
        $setting->update(['value' => '2026-12']);

        $this->fakeStats();

        $this->artisan('sync:sipp-statistics', ['--auto' => true])
            ->assertSuccessful();

        $this->assertDatabaseHas('case_statistics', ['period' => '2026-06']);
        $this->assertSame('2026-12', $setting->fresh()->value);
    }

    public function test_manual_month_sync_does_not_touch_the_display_period(): void
    {
        $setting = $this->periodSetting();

        $this->fakeStats();

        $this->artisan('sync:sipp-statistics', [
            '--month' => '05',
            '--year' => '2026',
        ])->assertSuccessful();

        $this->assertDatabaseHas('case_statistics', ['period' => '2026-05']);
        $this->assertSame('2026-03', $setting->fresh()->value);
    }

    public function test_auto_sync_failure_leaves_the_display_period_untouched(): void
    {
        $setting = $this->periodSetting();

        Http::fake([self::STATS_URL.'*' => Http::response('SIPP unavailable', 500)]);

        try {
            // The transport exception propagates out of the command (the
            // scheduler reports and swallows it in production).
            $this->artisan('sync:sipp-statistics', ['--auto' => true])->run();
        } catch (\Throwable) {
            // expected: the sync failed
        }

        $this->assertSame('2026-03', $setting->fresh()->value);
        $this->assertDatabaseCount('case_statistics', 0);
    }
}
