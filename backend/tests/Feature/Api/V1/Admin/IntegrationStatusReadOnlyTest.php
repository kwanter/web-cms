<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Enums\IntegrationRunStatus;
use App\Models\IntegrationRun;
use App\Models\RssItem;
use App\Models\Setting;
use App\Models\User;
use App\Models\YoutubeItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Ticket-006 — admin status reads are observational.
 *
 * The RSS and YouTube status endpoints report the latest integration run and
 * the item counters. They must not reconcile dead runs: a "running" row older
 * than the stale threshold is only ever finalized by the sync/start path, so
 * reading a status can never change persisted state.
 *
 * Every assertion here is about the ABSENCE of a side effect: the run rows
 * must stay byte-for-byte identical, and no row may be created.
 */
class IntegrationStatusReadOnlyTest extends TestCase
{
    use RefreshDatabase;

    private const RSS_FEED_URL = 'https://1.1.1.1/rss-feed';

    private const YOUTUBE_FEED_URL = 'https://1.1.1.1/youtube-feed';

    private function admin(): User
    {
        return User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);
    }

    private function runningRun(string $integration, string $source, int $ageSeconds): IntegrationRun
    {
        return IntegrationRun::query()->create([
            'integration_name' => $integration,
            'source' => $source,
            'status' => 'running',
            'started_at' => now()->subSeconds($ageSeconds),
        ])->refresh();
    }

    /**
     * The persisted state of a run row, field by field.
     *
     * @return array<string, mixed>
     */
    private function snapshot(IntegrationRun $run): array
    {
        return $run->getAttributes();
    }

    public function test_rss_status_get_leaves_stale_and_fresh_runs_unchanged(): void
    {
        $admin = $this->admin();

        RssItem::query()->create([
            'source_name' => 'Pengumuman',
            'source_url' => self::RSS_FEED_URL,
            'guid' => 'rss-readonly-001',
            'title' => 'Agenda MA',
            'link_url' => 'https://1.1.1.1/ma',
            'summary' => 'Ringkasan',
            'is_active' => true,
        ]);

        $stale = $this->runningRun('rss', self::RSS_FEED_URL, 901);
        $fresh = $this->runningRun('rss', self::RSS_FEED_URL, 10);

        $staleBefore = $this->snapshot($stale);
        $freshBefore = $this->snapshot($fresh);

        $response = $this->actingAs($admin)
            ->getJson('/api/v1/admin/rss-feeds/status')
            ->assertOk()
            ->assertJsonPath('data.id', $fresh->getKey())
            ->assertJsonPath('data.integration_name', 'rss')
            ->assertJsonPath('data.status', 'running')
            ->assertJsonPath('data.meta', null)
            ->assertJsonPath('stats.total', 1);

        // A second read must be just as inert as the first one.
        $this->actingAs($admin)
            ->getJson('/api/v1/admin/rss-feeds/status')
            ->assertOk()
            ->assertJsonPath('data.id', $fresh->getKey())
            ->assertJsonPath('stats.total', 1);

        $this->assertSame(
            $staleBefore,
            $this->snapshot($stale->refresh()),
            'The RSS status GET must not finalize the stale run.',
        );
        $this->assertSame(
            $freshBefore,
            $this->snapshot($fresh->refresh()),
            'The RSS status GET must not touch the fresh run.',
        );
        $this->assertSame(
            2,
            IntegrationRun::query()->count(),
            'The RSS status GET must not create integration run rows.',
        );
        $this->assertSame(1, RssItem::query()->count());
    }

    public function test_youtube_status_get_leaves_stale_and_fresh_runs_unchanged(): void
    {
        $admin = $this->admin();

        Setting::query()->updateOrCreate(
            ['key' => 'youtube_feed_url'],
            ['group' => 'integrations', 'value' => self::YOUTUBE_FEED_URL, 'is_public' => true],
        );

        YoutubeItem::query()->create([
            'source_name' => 'PN Tanah Grogot',
            'source_url' => self::YOUTUBE_FEED_URL,
            'video_id' => 'video-readonly-001',
            'title' => 'Video Layanan',
            'watch_url' => 'https://www.youtube.com/watch?v=video-readonly-001',
            'embed_url' => 'https://www.youtube.com/embed/video-readonly-001',
            'is_active' => true,
        ]);

        $stale = $this->runningRun('youtube', self::YOUTUBE_FEED_URL, 901);
        $fresh = $this->runningRun('youtube', self::YOUTUBE_FEED_URL, 10);

        $staleBefore = $this->snapshot($stale);
        $freshBefore = $this->snapshot($fresh);

        $this->actingAs($admin)
            ->getJson('/api/v1/admin/youtube-feed/status')
            ->assertOk()
            ->assertJsonPath('feed_url', self::YOUTUBE_FEED_URL)
            ->assertJsonPath('data.id', $fresh->getKey())
            ->assertJsonPath('data.integration_name', 'youtube')
            ->assertJsonPath('data.status', 'running')
            ->assertJsonPath('data.meta', null)
            ->assertJsonPath('stats.total', 1)
            ->assertJsonPath('stats.active', 1);

        // A second read must be just as inert as the first one.
        $this->actingAs($admin)
            ->getJson('/api/v1/admin/youtube-feed/status')
            ->assertOk()
            ->assertJsonPath('data.id', $fresh->getKey())
            ->assertJsonPath('stats.total', 1)
            ->assertJsonPath('stats.active', 1);

        $this->assertSame(
            $staleBefore,
            $this->snapshot($stale->refresh()),
            'The YouTube status GET must not finalize the stale run.',
        );
        $this->assertSame(
            $freshBefore,
            $this->snapshot($fresh->refresh()),
            'The YouTube status GET must not touch the fresh run.',
        );
        $this->assertSame(
            2,
            IntegrationRun::query()->count(),
            'The YouTube status GET must not create integration run rows.',
        );
        $this->assertSame(1, YoutubeItem::query()->count());
    }

    /**
     * The reconciliation the status GET must not do still happens when a sync
     * actually starts: a dead predecessor run is finalized so it cannot be
     * mistaken for a live sync.
     */
    public function test_rss_sync_start_path_still_finalizes_a_stale_running_run(): void
    {
        $admin = $this->admin();

        Setting::query()->updateOrCreate(
            ['key' => 'rss_sources'],
            [
                'group' => 'integrations',
                'value' => json_encode(['Test Feed' => self::RSS_FEED_URL]),
                'is_public' => false,
            ],
        );

        $stale = $this->runningRun('rss', self::RSS_FEED_URL, 901);

        Http::fake([
            self::RSS_FEED_URL => Http::response(<<<'XML'
                <rss><channel><item><guid>rss-sync-001</guid><title>Agenda MA</title><link>https://1.1.1.1/ma</link><description>Ringkasan MA</description><pubDate>Fri, 13 Mar 2026 10:00:00 +0800</pubDate></item></channel></rss>
            XML),
        ]);

        $this->actingAs($admin)
            ->postJson('/api/v1/admin/rss-feeds/sync')
            ->assertOk()
            ->assertJsonPath('synced_count', 1);

        $stale->refresh();
        $this->assertSame(
            IntegrationRunStatus::Failed,
            $stale->status,
            'Starting a sync must still finalize a dead predecessor run.',
        );
        $this->assertNotNull($stale->finished_at);
        $this->assertStringContainsString('auto-finalized', (string) $stale->error_message);

        $this->assertDatabaseHas('integration_runs', [
            'integration_name' => 'rss',
            'status' => 'success',
        ]);
    }

    public function test_youtube_sync_start_path_still_finalizes_a_stale_running_run(): void
    {
        $admin = $this->admin();

        Setting::query()->updateOrCreate(
            ['key' => 'youtube_feed_url'],
            ['group' => 'integrations', 'value' => self::YOUTUBE_FEED_URL, 'is_public' => true],
        );

        $stale = $this->runningRun('youtube', self::YOUTUBE_FEED_URL, 901);

        Http::fake([
            self::YOUTUBE_FEED_URL => Http::response(<<<'XML'
                <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
                  <title>PN Tanah Grogot</title>
                  <entry>
                    <yt:videoId>video-sync-001</yt:videoId>
                    <title>Video Layanan</title>
                    <published>2026-03-13T02:00:00+00:00</published>
                  </entry>
                </feed>
            XML),
        ]);

        $this->actingAs($admin)
            ->postJson('/api/v1/admin/youtube-feed/sync')
            ->assertOk()
            ->assertJsonPath('synced_count', 1);

        $stale->refresh();
        $this->assertSame(
            IntegrationRunStatus::Failed,
            $stale->status,
            'Starting a sync must still finalize a dead predecessor run.',
        );
        $this->assertNotNull($stale->finished_at);
        $this->assertStringContainsString('auto-finalized', (string) $stale->error_message);

        $this->assertDatabaseHas('integration_runs', [
            'integration_name' => 'youtube',
            'status' => 'success',
        ]);
    }
}
