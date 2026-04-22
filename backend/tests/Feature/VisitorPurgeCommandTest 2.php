<?php

namespace Tests\Feature;

use App\Models\VisitorEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VisitorPurgeCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_purge_removes_old_events_and_keeps_recent(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'recent',
            'path' => '/',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'old',
            'path' => '/berita',
            'visited_at' => now()->subDays(100),
        ]);

        $this->artisan('visitors:purge', ['--days' => 90])
            ->assertSuccessful()
            ->expectsOutputToContain('Purged 1 visitor events');

        $this->assertDatabaseCount('visitor_events', 1);
        $this->assertDatabaseHas('visitor_events', ['session_hash' => 'recent']);
    }

    public function test_purge_rejects_invalid_retention_days(): void
    {
        $this->artisan('visitors:purge', ['--days' => 0])
            ->assertFailed();
    }

    public function test_purge_uses_default_90_day_retention(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'boundary',
            'path' => '/',
            'visited_at' => now()->subDays(91),
        ]);

        $this->artisan('visitors:purge')
            ->assertSuccessful();

        $this->assertDatabaseCount('visitor_events', 0);
    }
}
