<?php

namespace Tests\Feature;

use App\Models\VisitorEvent;
use App\Models\VisitorStat;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class VisitorTrackingTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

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

    public function test_tracking_clears_homepage_payload_cache(): void
    {
        Cache::put('homepage:payload', ['visitor_stats' => ['total' => 0]], 300);

        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/',
        ], [
            'REMOTE_ADDR' => '203.0.113.11',
            'User-Agent' => 'Mozilla/5.0 Cache Test',
        ])->assertAccepted();

        $this->assertFalse(Cache::has('homepage:payload'));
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
}
