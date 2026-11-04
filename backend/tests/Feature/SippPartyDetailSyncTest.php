<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\SippSchedule;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The scraped listing has no parties column, so the sync must reach the
 * per-hearing detail page. These tests pin that wiring end to end: the parser's
 * tokens, the two-step fetch, and the config gate.
 */
class SippPartyDetailSyncTest extends TestCase
{
    use RefreshDatabase;

    private const LISTING = 'https://1.1.1.1/list_jadwal_sidang';

    private const RENDER = 'https://1.1.1.1/index.php/detil_jadwal_sidang';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->startOfDay());

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_schedule_url',
            'value' => self::LISTING,
            'is_public' => true,
        ]);

        // phpunit.xml disables enrichment (other sync tests assert exact
        // outbound traffic); enable it here and drop the production throttle.
        config([
            'sipp.party_details.enabled' => true,
            'sipp.party_details.throttle_ms' => 0,
        ]);
        Cache::flush();
    }

    private function listing(string $date): string
    {
        [$year, $month, $day] = explode('-', $date);
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        $indo = $day.' '.($months[(int) $month - 1] ?? 'Jan').'. '.$year;

        return <<<HTML
        <html><body>
        <table id="tablePerkaraAll"><tbody>
            <tr>
                <td>No</td><td>Tanggal Sidang</td><td>Nomor Perkara</td>
                <td>Sidang Keliling</td><td>Ruangan</td><td>Agenda</td><td>Detil</td>
            </tr>
            <tr><td>1</td><td>{$indo}</td><td>200/Pid.Sus/{$year}/PN Tgt</td><td>TIDAK</td>
                <td>Koesoemah Atmadja</td><td>Pengucapan putusan</td>
                <td>[<a href="#" onclick="detilSidang('dG9rZW4x')">Detil</a>]</td></tr>
        </tbody></table>
        <div class="total_perkara">Total : 1 Perkara</div>
        <div id="pageTitle"><b>JADWAL SIDANG - {$indo}</b></div>
        </body></html>
        HTML;
    }

    private function detail(string $parties): string
    {
        return <<<HTML
        <html><body>
        <table id="infoPerkara"><tbody>
            <tr><td>Nomor Perkara</td><td>200/Pid.Sus/2026/PN Tgt</td></tr>
            <tr><td id="first-child">Terdakwa </td><td>{$parties}</td></tr>
        </tbody></table>
        </body></html>
        HTML;
    }

    public function test_replaces_legacy_names_with_source_labeled_parties_on_resync(): void
    {
        $date = now()->format('Y-m-d');
        SippSchedule::query()->create([
            'external_id' => sha1('200/Pid.Sus/'.now()->year.'/PN Tgt|'.$date),
            'case_number' => '200/Pid.Sus/'.now()->year.'/PN Tgt',
            'hearing_date' => $date,
            'parties_summary' => 'Nama lama tanpa kedudukan',
            'source_url' => self::LISTING,
            'is_active' => true,
        ]);

        Http::fake([
            'https://1.1.1.1/list_jadwal_sidang*' => Http::response($this->listing($date)),
            'https://1.1.1.1/detil_jadwal_sidang/*' => Http::response('', 302, ['Location' => self::RENDER]),
            self::RENDER => Http::response($this->detail('1. SAMSURI Als SAM Bin HASAN<br />2. RUDI Bin PAHARUDIN')),
        ]);

        app(SippSyncService::class)->syncDate($date);

        $this->assertSame(
            "Terdakwa:\n1. SAMSURI Als SAM Bin HASAN\n2. RUDI Bin PAHARUDIN",
            SippSchedule::query()->value('parties_summary'),
        );
    }

    public function test_rolling_window_shares_the_detail_budget_and_resets_it_for_the_next_run(): void
    {
        config(['sipp.party_details.max_per_run' => 1]);
        Http::fake(function ($request) {
            if (preg_match('~/search/1/(\d{2})/(\d{2})/(\d{4})$~', $request->url(), $date)) {
                return Http::response($this->listing("{$date[3]}-{$date[2]}-{$date[1]}"));
            }

            if (str_contains($request->url(), '/detil_jadwal_sidang/')) {
                return Http::response('', 302, ['Location' => self::RENDER]);
            }

            return Http::response($this->detail('Published defendant'));
        });

        $service = app(SippSyncService::class);
        $summary = $service->syncRollingWindow();

        $this->assertCount(15, $summary->successfulDates);
        $this->assertSame(15, SippSchedule::query()->count());
        $this->assertSame(1, SippSchedule::query()->whereNotNull('parties_summary')->count());
        $tomorrow = now()->addDay()->format('Y-m-d');
        $service->syncDate($tomorrow);
        $this->assertSame("Terdakwa:\nPublished defendant", SippSchedule::query()->whereDate('hearing_date', $tomorrow)->value('parties_summary'));
    }

    public function test_enrichment_session_failure_preserves_valid_listing_reconciliation(): void
    {
        $date = now()->format('Y-m-d');
        $calls = 0;
        Http::fake(function () use ($date, &$calls) {
            if (++$calls === 2) {
                throw new ConnectionException('Session priming unavailable');
            }

            return Http::response($this->listing($date));
        });

        $summary = app(SippSyncService::class)->syncDate($date);

        $this->assertSame([$date], $summary->successfulDates);
        $this->assertSame('200/Pid.Sus/'.now()->year.'/PN Tgt', SippSchedule::query()->value('case_number'));
        $this->assertNull(SippSchedule::query()->value('parties_summary'));
        $this->assertStringContainsString('Session priming unavailable', $summary->warnings[0]);
    }

    public function test_disabled_enrichment_keeps_the_listing_only(): void
    {
        config(['sipp.party_details.enabled' => false]);
        $date = now()->format('Y-m-d');

        Http::fake(['https://1.1.1.1/*' => Http::response($this->listing($date))]);

        app(SippSyncService::class)->syncDate($date);

        Http::assertNotSent(fn ($request): bool => str_contains($request->url(), '/detil_jadwal_sidang/'));

        $this->assertNull(SippSchedule::query()->value('parties_summary'));
    }
}
