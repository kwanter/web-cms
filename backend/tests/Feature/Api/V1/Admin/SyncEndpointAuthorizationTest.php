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
 * GET routes (list/status) remain open to both roles.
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

    public function test_staff_humas_can_still_view_rss_feeds_and_status(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/rss-feeds')
            ->assertStatus(200);

        // Status endpoint may return 200 or 422/500 depending on live config;
        // the authz assertion is that it is NOT 403.
        $status = $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/rss-feeds/status');

        $this->assertNotSame(403, $status->status(), 'View/status must remain open to staff_humas.');
    }
}
