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
        // deleted_at/trash_expires_at are not mass-assignable — set explicitly.
        $trash = function (MediaFile $file, \DateTimeInterface $expires): void {
            $file->deleted_at = now();
            $file->trash_expires_at = $expires;
            $file->save();
        };

        $trash(MediaFile::factory()->create(), now()->addDays(2));
        $trash(MediaFile::factory()->create(), now()->addDays(20));
        MediaFile::factory()->create();

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/media-files/stats');

        // The endpoint must return 200 — if INTERVAL is reintroduced, SQLite
        // throws and this assertion fails.
        $response->assertSuccessful();
        $response->assertJsonStructure(['trash_count']);
    }

    public function test_media_stats_endpoint_pins_the_exact_wire_keys(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        MediaFile::factory()->create();

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/media-files/stats');

        $response->assertSuccessful();

        // The endpoint returns the bare stats object (no `data` envelope);
        // MediaFileStatsResource::$wrap is disabled to keep that contract.
        // This pins the eight-key wire shape the admin SPA consumes.
        $keys = array_keys($response->json());
        sort($keys);

        $this->assertSame(
            ['documents', 'expiring_soon', 'images', 'pdfs', 'total', 'total_size', 'trash_count', 'videos'],
            $keys,
        );

        // The resource casts aggregates that PDO may emit as strings — pin
        // the value types, not just the key names.
        foreach (['documents', 'expiring_soon', 'images', 'pdfs', 'total', 'trash_count', 'videos'] as $key) {
            $this->assertIsInt($response->json($key), "{$key} must be an int on the wire");
        }
        $this->assertIsInt($response->json('total_size'));
    }

    public function test_media_stats_on_an_empty_library_pins_total_size_null(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/media-files/stats');

        $response->assertSuccessful();

        // SUM(size) is NULL over zero rows: the resource must pass that null
        // through (the frontend contract is `total_size: number | null`)
        // instead of coercing it to 0 — a later
        // `(int) $this->resource['total_size']` "simplification" would flip
        // the wire to 0 and silently rot the contract.
        $this->assertSame([
            'total' => 0,
            'total_size' => null,
            'images' => 0,
            'videos' => 0,
            'pdfs' => 0,
            'documents' => 0,
            'trash_count' => 0,
            'expiring_soon' => 0,
        ], $response->json());
    }
}
