<?php

namespace Tests\Feature;

use App\Models\VisitorEvent;
use App\Services\Visitors\VisitorStatsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class VisitorRollupCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_visitor_rollup_command_aggregates_daily_weekly_monthly_and_total_counts(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'a',
            'path' => '/',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'b',
            'path' => '/berita',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'c',
            'path' => '/survei',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'a',
            'path' => '/pengumuman',
            'visited_at' => now(),
        ]);

        $this->artisan('visitors:rollup')
            ->assertSuccessful();

        $this->assertDatabaseHas('visitor_stats', [
            'date' => today()->startOfDay()->toDateTimeString(),
            'type' => 'daily',
            'count' => 3,
        ]);

        $this->assertDatabaseHas('visitor_stats', [
            'date' => today()->startOfWeek()->startOfDay()->toDateTimeString(),
            'type' => 'weekly',
            'count' => 3,
        ]);

        $this->assertDatabaseHas('visitor_stats', [
            'date' => today()->startOfMonth()->startOfDay()->toDateTimeString(),
            'type' => 'monthly',
            'count' => 3,
        ]);

        $this->assertDatabaseHas('visitor_stats', [
            'type' => 'total',
            'count' => 3,
        ]);
    }

    public function test_total_survives_purging_events_older_than_retention(): void
    {
        foreach (['a', 'b', 'c'] as $hash) {
            VisitorEvent::query()->create([
                'session_hash' => $hash,
                'path' => '/',
                'visited_at' => now()->subDays(100),
            ]);
        }

        $this->artisan('visitors:rollup')->assertSuccessful();
        $this->artisan('visitors:purge', ['--days' => 90])->assertSuccessful();

        Cache::forget('visitor_stats:snapshot:'.today()->toDateString());

        $this->assertSame(3, app(VisitorStatsService::class)->snapshot()['total']);
    }
}
