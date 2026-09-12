<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Setting;
use App\Models\User;
use App\Models\YoutubeItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class YoutubeFeedAdminTest extends TestCase
{
    use RefreshDatabase;

    private const FEED_URL = 'https://www.youtube.com/feeds/videos.xml?channel_id=UCtest123';

    private const FEED_XML = <<<'XML'
        <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
          <title>PN Tanah Grogot</title>
          <entry>
            <yt:videoId>videoFresh1</yt:videoId>
            <title>Video Baru</title>
            <published>2026-09-01T02:00:00+00:00</published>
            <media:group>
              <media:description>Deskripsi video baru</media:description>
            </media:group>
          </entry>
        </feed>
        XML;

    protected function setUp(): void
    {
        parent::setUp();

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'youtube_feed_url',
            'value' => self::FEED_URL,
            'is_public' => true,
        ]);
    }

    private function adminUser(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    public function test_sync_requires_admin_it(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/youtube-feed/sync')
            ->assertForbidden();
    }

    public function test_status_reports_feed_url_and_counts(): void
    {
        YoutubeItem::query()->create([
            'video_id' => 'videoActive1',
            'source_name' => 'PN Tanah Grogot',
            'source_url' => self::FEED_URL,
            'title' => 'Aktif',
            'watch_url' => 'https://www.youtube.com/watch?v=videoActive1',
            'embed_url' => 'https://www.youtube.com/embed/videoActive1',
            'thumbnail_url' => 'https://i.ytimg.com/vi/videoActive1/hqdefault.jpg',
            'summary' => '',
            'published_at' => now()->subDay(),
            'is_active' => true,
        ]);
        YoutubeItem::query()->create([
            'video_id' => 'videoInactive1',
            'source_name' => 'PN Tanah Grogot',
            'source_url' => self::FEED_URL,
            'title' => 'Nonaktif',
            'watch_url' => 'https://www.youtube.com/watch?v=videoInactive1',
            'embed_url' => 'https://www.youtube.com/embed/videoInactive1',
            'thumbnail_url' => 'https://i.ytimg.com/vi/videoInactive1/hqdefault.jpg',
            'summary' => '',
            'published_at' => now()->subDays(2),
            'is_active' => false,
        ]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/v1/admin/youtube-feed/status')
            ->assertOk()
            ->assertJsonPath('feed_url', self::FEED_URL)
            ->assertJsonPath('stats.total', 2)
            ->assertJsonPath('stats.active', 1)
            ->assertJsonPath('data', null);
    }

    public function test_sync_updates_items_and_deactivates_stale_entries(): void
    {
        $admin = $this->adminUser();

        // A video left over from a PREVIOUS feed URL: must be deactivated by
        // the sync so the homepage stops showing it after the URL changes.
        YoutubeItem::query()->create([
            'video_id' => 'videoStale9',
            'source_name' => 'Old Channel',
            'source_url' => 'https://www.youtube.com/feeds/videos.xml?channel_id=UCold',
            'title' => 'Video Lama',
            'watch_url' => 'https://www.youtube.com/watch?v=videoStale9',
            'embed_url' => 'https://www.youtube.com/embed/videoStale9',
            'thumbnail_url' => 'https://i.ytimg.com/vi/videoStale9/hqdefault.jpg',
            'summary' => '',
            'published_at' => now()->subMonth(),
            'is_active' => true,
        ]);

        Http::fake([self::FEED_URL => Http::response(self::FEED_XML)]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/youtube-feed/sync')
            ->assertOk()
            ->assertJsonPath('synced_count', 1)
            ->assertJsonPath('data.status', 'success');

        $fresh = YoutubeItem::query()->where('video_id', 'videoFresh1')->first();
        $this->assertNotNull($fresh);
        $this->assertTrue((bool) $fresh->is_active);
        $this->assertSame('PN Tanah Grogot', $fresh->source_name);

        $this->assertFalse((bool) YoutubeItem::query()->where('video_id', 'videoStale9')->value('is_active'));
    }

    public function test_sync_failure_reports_error_and_keeps_items(): void
    {
        $this->adminUser();

        Http::fake([self::FEED_URL => Http::response('backend exploded', 500)]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/v1/admin/youtube-feed/sync')
            ->assertStatus(500)
            ->assertJsonStructure(['message']);

        $this->assertSame(0, YoutubeItem::query()->count());
    }

    public function test_index_lists_items_with_search(): void
    {
        $this->adminUser();

        YoutubeItem::query()->create([
            'video_id' => 'videoA1',
            'source_name' => 'PN Tanah Grogot',
            'source_url' => self::FEED_URL,
            'title' => 'Sosialisasi layanan',
            'watch_url' => 'https://www.youtube.com/watch?v=videoA1',
            'embed_url' => 'https://www.youtube.com/embed/videoA1',
            'thumbnail_url' => 'https://i.ytimg.com/vi/videoA1/hqdefault.jpg',
            'summary' => '',
            'published_at' => now()->subDay(),
            'is_active' => true,
        ]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/v1/admin/youtube-feed?search=sosialisasi')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.video_id', 'videoA1');
    }
}
