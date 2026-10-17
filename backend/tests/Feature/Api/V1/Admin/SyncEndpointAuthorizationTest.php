<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Authorization boundary for outbound-sync endpoints (audit F12).
 *
 * RSS and SIPP sync issue outbound HTTP to third-party services and are
 * infrastructure-sensitive. They are scoped to admin_it — consistent with
 * system-updates and wordpress-import — so a staff_humas user cannot trigger
 * external syncs (traffic-amplification / SSRF surface).
 *
 * `staff_humas` cannot access integration endpoints; `admin_it` retains reads
 * and is the only role that can trigger syncs.
 */
class SyncEndpointAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_staff_humas_is_forbidden_from_rss_sync(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $response = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/rss-feeds/sync');

        $response->assertForbidden();
    }

    public function test_staff_humas_is_forbidden_from_sipp_sync(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $response = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/sipp-schedules/sync');

        $response->assertForbidden();
    }

    public function test_staff_humas_cannot_view_admin_integration_feeds(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/rss-feeds')
            ->assertForbidden();

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/rss-feeds/status')
            ->assertForbidden();

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/sipp-schedules')
            ->assertForbidden();

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/youtube-feed')
            ->assertForbidden();
    }
}
