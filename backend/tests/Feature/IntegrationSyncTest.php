<?php

namespace Tests\Feature;

use App\Models\RssItem;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\YoutubeItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class IntegrationSyncTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_rss_sync_parses_and_persists_feed_items(): void
    {
        Http::fake([
            'https://rss.pt-yogyakarta.go.id/?maripengumuman' => Http::response(<<<'XML'
                <rss><channel><item><guid>ma-001</guid><title>Agenda MA</title><link>https://1.1.1.1/ma</link><description>Ringkasan MA</description><pubDate>Fri, 13 Mar 2026 10:00:00 +0800</pubDate></item></channel></rss>
            XML),
            'https://rss.pt-yogyakarta.go.id/?badilumpengumuman' => Http::response(<<<'XML'
                <rss><channel><item><guid>bd-001</guid><title>Agenda Badilum</title><link>https://1.1.1.1/badilum</link><description>Ringkasan Badilum</description><pubDate>Fri, 13 Mar 2026 09:00:00 +0800</pubDate></item></channel></rss>
            XML),
        ]);

        $this->artisan('integrations:sync-rss')
            ->assertSuccessful();

        $this->assertDatabaseHas('rss_items', [
            'guid' => 'ma-001',
            'title' => 'Agenda MA',
        ]);

        $this->assertSame(2, RssItem::query()->count());
    }

    public function test_youtube_sync_populates_homepage_payload(): void
    {
        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'youtube_feed_url',
            'value' => 'https://1.1.1.1/youtube-feed',
            'is_public' => true,
        ]);

        Http::fake([
            'https://1.1.1.1/youtube-feed' => Http::response(<<<'XML'
                <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
                  <title>PN Tanah Grogot</title>
                  <entry>
                    <yt:videoId>video001</yt:videoId>
                    <title>Video Layanan</title>
                    <published>2026-03-13T02:00:00+00:00</published>
                    <media:group>
                      <media:description>Video resmi</media:description>
                    </media:group>
                  </entry>
                </feed>
            XML),
        ]);

        $this->artisan('integrations:sync-youtube')
            ->assertSuccessful();

        $this->assertDatabaseHas('youtube_items', [
            'video_id' => 'video001',
            'title' => 'Video Layanan',
        ]);

        $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->assertJsonPath('integrations.youtube_items.0.video_id', 'video001');

        $this->assertSame(1, YoutubeItem::query()->count());
    }

    public function test_sipp_sync_populates_public_schedule_endpoint(): void
    {
        // Fixture recognized-with-rows.html contains "Selasa, 07 Jul. 2026".
        // Freeze time so the date-match invariant in parsePage() passes.
        $this->travelTo(Carbon::create(2026, 7, 7));
        $today = now(config('app.timezone'))->format('Y-m-d');
        $settingUrl = 'https://1.1.1.1/sipp-base/list_jadwal_sidang';
        $todayUrl = "{$settingUrl}/search/1/".implode('/', array_reverse(explode('-', $today)));
        $recognizedWithRows = file_get_contents(base_path('tests/Fixtures/Sipp/recognized-with-rows.html'));
        $recognizedEmpty = file_get_contents(base_path('tests/Fixtures/Sipp/recognized-empty.html'));

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_schedule_url',
            'value' => $settingUrl,
            'is_public' => true,
        ]);

        Http::fake([
            $todayUrl => Http::response($recognizedWithRows),
            '1.1.1.1/sipp-base/*' => Http::response($recognizedEmpty),
        ]);

        $this->artisan('integrations:sync-sipp')
            ->assertSuccessful();

        $this->assertGreaterThan(0, SippSchedule::query()->count());
        $this->signedGetJson('/api/v1/public/jadwal-sidang')
            ->assertOk()
            ->assertJsonStructure(['data', 'total', 'per_page']);
    }

    public function test_jadwal_endpoint_serves_past_dates_when_explicitly_requested(): void
    {
        $yesterday = now(config('app.timezone'))->subDay()->toDateString();

        SippSchedule::query()->create([
            'external_id' => 'past-1',
            'hearing_date' => $yesterday,
            'hearing_time' => '09:00',
            'case_number' => '1/Pdt.G/2026/PN.Tgt',
            'agenda' => 'Uji tanggal lampau',
            'courtroom' => 'Ruang Sidang 1',
            'parties_summary' => 'Pihak A vs Pihak B',
            'source_url' => 'https://sipp.example.com',
            'is_active' => true,
        ]);

        // Explicit date: the exact day is queried without the rolling-window
        // clamp, so recorded past hearings stay reachable.
        $this->signedGetJson("/api/v1/public/jadwal-sidang?date={$yesterday}")
            ->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.case_number', '1/Pdt.G/2026/PN.Tgt');

        // Default (no date) stays on the upcoming window: the past row is excluded.
        $this->signedGetJson('/api/v1/public/jadwal-sidang')
            ->assertOk()
            ->assertJsonPath('total', 0);
    }
}
