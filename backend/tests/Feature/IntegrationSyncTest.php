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
        Setting::query()->updateOrCreate(['key' => 'rss_sources'], [
            'group' => 'integrations',
            'value' => json_encode([
                'Pengumuman Mahkamah Agung RI' => 'https://1.1.1.1/?maripengumuman',
                'Pengumuman Badilum' => 'https://1.1.1.1/?badilumpengumuman',
            ], JSON_THROW_ON_ERROR),
            'is_public' => true,
        ]);
        Http::preventStrayRequests();
        Http::fake([
            'https://1.1.1.1/?maripengumuman' => Http::response(<<<'XML'
                <rss><channel><item><guid>ma-001</guid><title>Agenda MA</title><link>https://1.1.1.1/ma</link><description>Ringkasan MA</description><pubDate>Fri, 13 Mar 2026 10:00:00 +0800</pubDate></item></channel></rss>
            XML),
            'https://1.1.1.1/?badilumpengumuman' => Http::response(<<<'XML'
                <rss><channel><item><guid>bd-001</guid><title>Agenda Badilum</title><link>https://1.1.1.1/badilum</link><description>Ringkasan Badilum</description><pubDate>Fri, 13 Mar 2026 09:00:00 +0800</pubDate></item></channel></rss>
            XML),
        ]);

        $this->artisan('integrations:sync-rss')
            ->assertSuccessful();

        $this->assertDatabaseHas('rss_items', [
            'guid' => 'rss:'.hash('sha256', 'https://1.1.1.1/?maripengumuman').':'.sha1('ma-001'),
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

    public function test_youtube_sync_uses_the_data_api_when_a_key_is_configured(): void
    {
        YoutubeItem::query()->create([
            'video_id' => 'staleVideo',
            'source_name' => 'PN Tanah Grogot',
            'source_url' => 'https://1.1.1.1/youtube-feed',
            'title' => 'Video lama',
            'watch_url' => 'https://www.youtube.com/watch?v=staleVideo',
            'embed_url' => 'https://www.youtube.com/embed/staleVideo',
            'is_active' => true,
        ]);

        Setting::query()->updateOrCreate(
            ['key' => 'youtube_feed_url'],
            ['group' => 'integrations', 'value' => 'https://www.youtube.com/feeds/videos.xml?channel_id=UC6YELo56YyIEIhLoZ4etmg', 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'youtube_api_key'],
            ['group' => 'integrations', 'value' => 'test-api-key', 'is_public' => false],
        );

        Http::fake([
            'https://www.googleapis.com/youtube/v3/channels*' => Http::response([
                'items' => [['snippet' => ['title' => 'PN Tanah Grogot']]],
            ]),
            'https://www.googleapis.com/youtube/v3/playlistItems*' => Http::response([
                'items' => [[
                    'snippet' => [
                        'title' => 'Video Layanan API',
                        'description' => 'Video resmi',
                        'publishedAt' => '2026-03-13T02:00:00Z',
                        'resourceId' => ['videoId' => 'videoApi001'],
                        'thumbnails' => ['medium' => ['url' => 'https://i.ytimg.com/vi/videoApi001/mqdefault.jpg']],
                    ],
                ]],
            ]),
        ]);

        $this->artisan('integrations:sync-youtube')
            ->assertSuccessful();

        $this->assertDatabaseHas('youtube_items', [
            'video_id' => 'videoApi001',
            'title' => 'Video Layanan API',
            'source_name' => 'PN Tanah Grogot',
            'is_active' => true,
        ]);

        // Uploads playlist id = channel id with the UC prefix swapped for UU.
        Http::assertSent(fn ($request) => str_contains($request->url(), 'playlistId=UU6YELo56YyIEIhLoZ4etmg'));

        // The video the new source no longer lists is deactivated.
        $this->assertFalse(YoutubeItem::query()->where('video_id', 'staleVideo')->value('is_active'));
    }

    public function test_youtube_sync_falls_back_to_the_xml_feed_when_the_api_fails(): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'youtube_feed_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/youtube-feed', 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'youtube_api_key'],
            ['group' => 'integrations', 'value' => 'test-api-key', 'is_public' => false],
        );

        Http::fake([
            'https://www.googleapis.com/*' => Http::response(
                ['error' => ['message' => 'YouTube Data API quota exceeded']],
                403,
            ),
            'https://1.1.1.1/youtube-feed' => Http::response(<<<'XML'
                <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
                  <title>PN Tanah Grogot</title>
                  <entry>
                    <yt:videoId>videoXml001</yt:videoId>
                    <title>Video dari feed XML</title>
                    <published>2026-03-13T02:00:00+00:00</published>
                  </entry>
                </feed>
            XML),
        ]);

        $this->artisan('integrations:sync-youtube')
            ->assertSuccessful();

        $this->assertDatabaseHas('youtube_items', [
            'video_id' => 'videoXml001',
            'title' => 'Video dari feed XML',
        ]);
    }

    public function test_youtube_api_key_stays_out_of_the_public_payload(): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'youtube_api_key'],
            ['group' => 'integrations', 'value' => 'secret-key-value', 'is_public' => false],
        );

        $this->signedGetJson('/api/v1/public/chrome')
            ->assertOk()
            ->assertJsonMissing(['youtube_api_key' => 'secret-key-value']);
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
