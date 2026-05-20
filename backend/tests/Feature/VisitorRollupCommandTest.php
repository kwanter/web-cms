<?php

namespace Tests\Feature;

use App\Models\VisitorEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
}
