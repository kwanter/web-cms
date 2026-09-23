<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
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

    private const STATS_URL = 'https://1.1.1.1/statistik_perkara';

    protected function setUp(): void
    {
        parent::setUp();

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_schedule_url',
            'value' => 'https://1.1.1.1/list_jadwal_sidang',
            'is_public' => true,
        ]);
    }

    private function statsHtml(): string
    {
        return <<<'HTML'
        <html><body>
        <table id="tablePerkaraAll">
          <tr><th>No</th><th>Klasifikasi</th><th>Sisa Bulan Lalu</th><th>Perkara Masuk</th><th>Putus</th><th>Minutasi</th><th>Belum Minutasi</th><th>Sisa</th></tr>
          <tr><td>1</td><td>Gugatan</td><td>12</td><td>3</td><td>4</td><td>2</td><td>1</td><td>8</td></tr>
          <tr><td>2</td><td>Total</td><td>12</td><td>3</td><td>4</td><td>2</td><td>1</td><td>8</td></tr>
        </table>
        </body></html>
        HTML;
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
        $this->travelTo(now()->year === 2026 ? now() : now());

        $setting = $this->periodSetting();

        Http::fake([self::STATS_URL => Http::response($this->statsHtml())]);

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

        Http::fake([self::STATS_URL => Http::response($this->statsHtml())]);

        $this->artisan('sync:sipp-statistics', ['--auto' => true])
            ->assertSuccessful();

        $this->assertSame('2026-12', $setting->fresh()->value);
    }

    public function test_manual_month_sync_does_not_touch_the_display_period(): void
    {
        $setting = $this->periodSetting();

        Http::fake([self::STATS_URL => Http::response($this->statsHtml())]);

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

        Http::fake([self::STATS_URL => Http::response('SIPP unavailable', 500)]);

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
