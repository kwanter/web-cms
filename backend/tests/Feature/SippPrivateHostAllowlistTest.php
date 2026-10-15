<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The office-LAN push runner reaches SIPP on its private address, which the
 * SSRF guard rejects by default. The exemption is env-gated and exact-host, so
 * it must be wired through SippSyncService and stay inert unless configured.
 */
class SippPrivateHostAllowlistTest extends TestCase
{
    use RefreshDatabase;

    private const SIPP_LAN_BASE = 'http://192.168.5.11/list_jadwal_sidang';

    private const GUARD_MESSAGE = 'alamat privat/internal';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->startOfDay());

        Setting::query()->updateOrCreate(
            ['key' => 'sipp_schedule_url'],
            ['group' => 'integrations', 'value' => self::SIPP_LAN_BASE, 'is_public' => true],
        );

        // Empty key forces the HTML path, which is the path the runner uses
        // when no SIPP API key has been stored yet.
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => '', 'is_public' => false],
        );

        Cache::flush();
    }

    public function test_private_sipp_host_stays_blocked_without_the_allowlist(): void
    {
        Http::fake(fn () => Http::response($this->recognizedEmptyHtml()));

        $summary = app(SippSyncService::class)->syncRollingWindow();

        // The guard rejects before any request leaves the process.
        Http::assertNothingSent();
        $this->assertSame([], $summary->successfulDates);
        $this->assertStringContainsString(self::GUARD_MESSAGE, $summary->failedDates[0]['message']);
    }

    public function test_private_sipp_host_is_fetched_once_the_host_is_allowlisted(): void
    {
        config(['app.outbound_allowed_private_hosts' => ['192.168.5.11']]);

        Http::fake(fn () => Http::response($this->recognizedEmptyHtml()));

        $summary = app(SippSyncService::class)->syncRollingWindow();

        Http::assertSent(fn (Request $request): bool => str_starts_with($request->url(), self::SIPP_LAN_BASE));

        foreach ($summary->failedDates as $failure) {
            $this->assertStringNotContainsString(self::GUARD_MESSAGE, $failure['message']);
        }
    }

    /**
     * Parser-recognizable page with no hearings. The parser receives the date
     * explicitly, so a fixed title label keeps the fixture independent of the
     * travel target.
     */
    private function recognizedEmptyHtml(): string
    {
        return <<<'HTML'
        <html><body>
        <table id="tablePerkaraAll"><tbody>
            <tr>
                <td>No</td><td>Tanggal Sidang</td><td>Nomor Perkara</td>
                <td>Sidang Keliling</td><td>Ruangan</td><td>Agenda</td><td>Detil</td>
            </tr>
            <tr><td colspan="7" align="center">Data Tidak diTemukan</td></tr>
        </tbody></table>
        <div id="pageTitle"><b>JADWAL SIDANG - 15 Okt. 2026</b></div>
        </body></html>
        HTML;
    }
}
