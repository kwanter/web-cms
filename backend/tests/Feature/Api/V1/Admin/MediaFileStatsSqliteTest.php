<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * SQLite-portability regression coverage for audit F11.
 *
 * MediaFileController::stats() previously used a raw MySQL `INTERVAL 7 DAY`
 * expression in selectRaw(). SQLite (the test driver) does not support
 * INTERVAL, so the query silently broke SQLite<->MySQL parity. The fix binds
 * a computed timestamp via a placeholder. This test exercises the stats
 * endpoint on SQLite so a future reintroduction of driver-specific SQL fails
 * fast instead of silently breaking one driver.
 */
class MediaFileStatsSqliteTest extends TestCase
{
    use RefreshDatabase;

    public function test_media_stats_endpoint_succeeds_on_sqlite_with_trashed_files(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        // One trashed file expiring soon, one expiring later, one live.
        MediaFile::factory()->create([
            'deleted_at' => now(),
            'trash_expires_at' => now()->addDays(2),
        ]);
        MediaFile::factory()->create([
            'deleted_at' => now(),
            'trash_expires_at' => now()->addDays(20),
        ]);
        MediaFile::factory()->create(['deleted_at' => null]);

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/media-files/stats');

        // The endpoint must return 200 — if INTERVAL is reintroduced, SQLite
        // throws and this assertion fails.
        $response->assertSuccessful();
        $response->assertJsonStructure(['trash_count']);
    }
}
