<?php

namespace Tests\Feature;

use App\Models\VisitorEvent;
use App\Models\VisitorStat;
use App\Services\Visitors\VisitorStatsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class VisitorTrackingTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::forget('visitor_stats:snapshot:'.today()->toDateString());
    }

    public function test_same_visitor_across_different_paths_counts_once_after_rollup(): void
    {
        $headers = [
            'REMOTE_ADDR' => '203.0.113.10',
            'User-Agent' => 'Mozilla/5.0 Visitor Counter Test',
        ];

        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/',
        ], $headers)->assertAccepted();

        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/berita',
        ], $headers)->assertAccepted();

        $this->assertSame(2, VisitorEvent::query()->count());

        $this->artisan('visitors:rollup')
            ->assertSuccessful();

        $this->assertDatabaseHas('visitor_stats', [
            'type' => 'daily',
            'count' => 1,
        ]);
        $this->assertDatabaseHas('visitor_stats', [
            'type' => 'weekly',
            'count' => 1,
        ]);
        $this->assertDatabaseHas('visitor_stats', [
            'type' => 'monthly',
            'count' => 1,
        ]);
        $this->assertDatabaseHas('visitor_stats', [
            'type' => 'yearly',
            'count' => 1,
        ]);
        $this->assertDatabaseHas('visitor_stats', [
            'type' => 'total',
            'count' => 1,
        ]);
    }

    public function test_tracking_preserves_homepage_payload_cache(): void
    {
        Cache::put('homepage:payload', ['visitor_stats' => ['total' => 0]], 300);

        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/',
        ], [
            'REMOTE_ADDR' => '203.0.113.11',
            'User-Agent' => 'Mozilla/5.0 Cache Test',
        ])->assertAccepted();

        $this->assertTrue(Cache::has('homepage:payload'));
        $this->assertSame(1, VisitorEvent::query()->count());
    }

    public function test_snapshot_reuses_cache_after_new_event(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'visitor-a',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $service = app(VisitorStatsService::class);
        $this->assertSame(1, $service->snapshot()['total']);

        VisitorEvent::query()->create([
            'session_hash' => 'visitor-b',
            'path' => '/',
            'visited_at' => now(),
        ]);

        // Cached for SNAPSHOT_CACHE_TTL (60 s): a warm read keeps serving the
        // old snapshot so homepage fan-out does not hit the events table.
        // Admin surfaces call snapshot(fresh: true) instead.
        $this->assertSame(1, $service->snapshot()['total']);
    }

    public function test_fresh_snapshot_bypasses_cache_and_refreshes_it(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'visitor-a',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $service = app(VisitorStatsService::class);
        $this->assertSame(1, $service->snapshot()['total']);

        VisitorEvent::query()->create([
            'session_hash' => 'visitor-b',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $this->assertSame(1, $service->snapshot()['total']);

        // A fresh read computes now and warms the cache for ordinary readers.
        $this->assertSame(2, $service->snapshot(fresh: true)['total']);
        $this->assertSame(2, $service->snapshot()['total']);
    }

    public function test_rollup_refreshes_snapshot_cache_with_new_event(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'visitor-a',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $service = app(VisitorStatsService::class);
        $service->snapshot();

        VisitorEvent::query()->create([
            'session_hash' => 'visitor-b',
            'path' => '/',
            'visited_at' => now(),
        ]);

        // rollup() always computes fresh data and refreshes the snapshot cache
        $this->assertSame(2, $service->rollup()['total']);
        $this->assertSame(2, $service->snapshot()['total']);
        $this->assertDatabaseHas('visitor_stats', ['type' => 'total', 'count' => 2]);
    }

    public function test_rollup_does_not_duplicate_total_rows_when_run_repeatedly(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'visitor-a',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $this->artisan('visitors:rollup')->assertSuccessful();
        $this->artisan('visitors:rollup')->assertSuccessful();

        $this->assertSame(1, VisitorStat::query()->where('type', 'total')->count());
        $this->assertSame(1, VisitorStat::query()->where('type', 'total')->value('count'));
    }

    public function test_forwarded_visitor_identity_separates_visitors_behind_the_proxy(): void
    {
        foreach (['198.51.100.7', '198.51.100.8'] as $visitorIp) {
            $this->signedPostJson('/api/v1/public/visitors', [
                'path' => '/',
            ], [
                'REMOTE_ADDR' => '10.0.0.5',
                'X-Visitor-IP' => $visitorIp,
                'User-Agent' => 'Mozilla/5.0 (X11; Linux x86_64; rv:141.0) Gecko/20100101 Firefox/141.0',
            ])->assertAccepted();
        }

        $this->assertSame(2, VisitorEvent::query()->pluck('session_hash')->unique()->count());
        $this->assertSame(2, app(VisitorStatsService::class)->snapshot()['today']);
    }
}
