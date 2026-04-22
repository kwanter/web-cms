<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_user_cannot_access_admin_routes(): void
    {
        $response = $this->getJson('/api/v1/admin/posts');

        $response->assertUnauthorized();
    }

    public function test_staff_humas_can_access_posts(): void
    {
        $user = User::factory()->create(['role' => 'staff_humas', 'password' => bcrypt('password')]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/admin/posts');

        $response->assertOk();
    }

    public function test_staff_humas_cannot_access_users(): void
    {
        $user = User::factory()->create(['role' => 'staff_humas', 'password' => bcrypt('password')]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/admin/users');

        $response->assertForbidden();
    }

    public function test_staff_humas_cannot_access_settings(): void
    {
        $user = User::factory()->create(['role' => 'staff_humas', 'password' => bcrypt('password')]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/admin/settings');

        $response->assertForbidden();
    }

    public function test_admin_it_can_access_users(): void
    {
        $user = User::factory()->create(['role' => 'admin_it', 'password' => bcrypt('password')]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/admin/users');

        $response->assertOk();
    }

    public function test_admin_it_can_access_settings(): void
    {
        $user = User::factory()->create(['role' => 'admin_it', 'password' => bcrypt('password')]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/admin/settings');

        $response->assertOk();
    }
}
