<?php

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

/**
 * INTEGRATION_SYNC_HEARTBEAT_URL contract: the sync commands ping the URL on
 * completion and "{url}/fail" when the run crashes or a SIPP window fully
 * fails. Partial windows and blank URLs stay silent on the /fail channel.
 */
class IntegrationSyncHeartbeatTest extends TestCase
{
    use RefreshDatabase;

    private const HEARTBEAT_URL = 'https://1.1.1.1/hb';

    private const RSS_URL = 'https://1.1.1.1/rss';

    protected function setUp(): void
    {
        parent::setUp();

        config(['backup.integration_sync_heartbeat_url' => self::HEARTBEAT_URL]);

        Setting::query()->updateOrCreate(['key' => 'rss_sources'], [
            'group' => 'integrations',
            'value' => json_encode(['Test feed' => self::RSS_URL], JSON_THROW_ON_ERROR),
            'is_public' => true,
        ]);
        Http::preventStrayRequests();
    }

    public function test_rss_success_pings_the_heartbeat_url(): void
    {
        Http::fake([
            self::RSS_URL => Http::response(
                '<rss><channel><item><guid>x1</guid><title>T</title></item></channel></rss>'
            ),
            self::HEARTBEAT_URL => Http::response('', 200),
        ]);

        $this->artisan('integrations:sync-rss')
            ->assertSuccessful();

        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === self::HEARTBEAT_URL);
    }

    public function test_rss_source_failure_pings_fail_suffix(): void
    {
        Http::fake([
            self::RSS_URL => Http::response('boom', 500),
            self::HEARTBEAT_URL.'/fail' => Http::response('', 200),
        ]);

        try {
            // The command rethrows sync failures (pre-existing semantics);
            // the fail-soft heartbeat must have fired before the rethrow.
            $this->artisan('integrations:sync-rss')->run();
        } catch (\Throwable) {
        }

        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === self::HEARTBEAT_URL.'/fail');
    }

    public function test_blank_heartbeat_url_is_a_noop(): void
    {
        config(['backup.integration_sync_heartbeat_url' => null]);

        Http::fake([
            self::RSS_URL => Http::response(
                '<rss><channel><item><guid>x1</guid><title>T</title></item></channel></rss>'
            ),
        ]);

        $this->artisan('integrations:sync-rss')
            ->assertSuccessful();

        Http::assertNotSent(fn (Request $request) => str_starts_with($request->url(), self::HEARTBEAT_URL));
    }

    public function test_sipp_fully_failed_window_pings_fail_suffix_and_logs(): void
    {
        Log::spy();

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_schedule_url',
            'value' => 'https://1.1.1.1/sipp-base/list_jadwal_sidang',
            'is_public' => true,
        ]);

        Http::fake([
            '1.1.1.1/sipp-base/*' => Http::response('SIPP unavailable', 500),
            self::HEARTBEAT_URL.'/fail' => Http::response('', 200),
        ]);

        $this->artisan('integrations:sync-sipp')
            ->assertSuccessful();

        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === self::HEARTBEAT_URL.'/fail');
        Log::shouldHaveReceived('warning')->withArgs(
            fn (string $message): bool => $message === 'SIPP schedule sync finished with failures.'
        );
    }

    public function test_sipp_partial_window_pings_success_url(): void
    {
        // Fixture recognized-empty.html needs the rolling window anchored on
        // 2026-07-07 (same date-match invariant as IntegrationSyncTest).
        $this->travelTo(Carbon::create(2026, 7, 7));

        $settingUrl = 'https://1.1.1.1/sipp-base/list_jadwal_sidang';
        $todayUrl = "{$settingUrl}/search/1/".implode('/', array_reverse(explode('-', now(config('app.timezone'))->format('Y-m-d'))));

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_schedule_url',
            'value' => $settingUrl,
            'is_public' => true,
        ]);

        Http::fake([
            $todayUrl => Http::response('SIPP error page', 500),
            '1.1.1.1/sipp-base/*' => Http::response(
                file_get_contents(base_path('tests/Fixtures/Sipp/recognized-empty.html'))
            ),
            self::HEARTBEAT_URL => Http::response('', 200),
        ]);

        $this->artisan('integrations:sync-sipp')
            ->assertSuccessful();

        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === self::HEARTBEAT_URL);
        Http::assertNotSent(fn (Request $request) => $request->url() === self::HEARTBEAT_URL.'/fail');
    }
}
