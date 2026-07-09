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
                <rss><channel><item><guid>ma-001</guid><title>Agenda MA</title><link>https://example.test/ma</link><description>Ringkasan MA</description><pubDate>Fri, 13 Mar 2026 10:00:00 +0800</pubDate></item></channel></rss>
            XML),
            'https://rss.pt-yogyakarta.go.id/?badilumpengumuman' => Http::response(<<<'XML'
                <rss><channel><item><guid>bd-001</guid><title>Agenda Badilum</title><link>https://example.test/badilum</link><description>Ringkasan Badilum</description><pubDate>Fri, 13 Mar 2026 09:00:00 +0800</pubDate></item></channel></rss>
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
            'value' => 'https://example.test/youtube-feed',
            'is_public' => true,
        ]);

        Http::fake([
            'https://example.test/youtube-feed' => Http::response(<<<'XML'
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
        $settingUrl = 'https://example.test/sipp-base/list_jadwal_sidang';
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
            'example.test/sipp-base/*' => Http::response($recognizedEmpty),
        ]);

        $this->artisan('integrations:sync-sipp')
            ->assertSuccessful();

        $this->assertGreaterThan(0, SippSchedule::query()->count());
        $this->signedGetJson('/api/v1/public/jadwal-sidang')
            ->assertOk()
            ->assertJsonStructure(['data', 'total', 'per_page']);
    }
}
