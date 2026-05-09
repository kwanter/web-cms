<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserApiTest extends TestCase
{
    use RefreshDatabase;

    private User $adminUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->adminUser = User::factory()->create(['role' => 'admin_it']);
    }

    public function test_index_returns_paginated_users(): void
    {
        $this->actingAs($this->adminUser, 'sanctum');

        User::factory()->count(3)->create();

        $response = $this->getJson('/api/v1/admin/users');

        $response->assertOk();
        $this->assertNotNull($response->json('data'));
        $this->assertCount(4, $response->json('data'));
    }

    public function test_store_creates_user_with_is_active(): void
    {
        $payload = [
            'nip' => '19990101001',
            'name' => 'Budi Santoso',
            'role' => 'staff_humas',
            'password' => 'secretpassword',
            'is_active' => true,
        ];

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->postJson('/api/v1/admin/users', $payload);

        $response->assertCreated();
        $this->assertTrue((bool) $response->json('data.is_active'));
        $this->assertDatabaseHas('users', ['nip' => '19990101001']);
    }

    public function test_store_defaults_is_active_to_true(): void
    {
        $payload = [
            'nip' => '19990101002',
            'name' => 'Dewi Lestari',
            'role' => 'staff_humas',
            'password' => 'secretpassword',
        ];

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->postJson('/api/v1/admin/users', $payload);

        $response->assertCreated();
        $this->assertTrue((bool) $response->json('data.is_active'));
    }

    public function test_show_returns_user_with_is_active(): void
    {
        $user = User::factory()->create(['is_active' => false]);

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->getJson("/api/v1/admin/users/{$user->id}");

        $response->assertOk();
        $this->assertFalse((bool) $response->json('data.is_active'));
    }

    public function test_update_toggles_is_active(): void
    {
        $user = User::factory()->create(['is_active' => true]);

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->putJson("/api/v1/admin/users/{$user->id}", ['is_active' => false]);

        $response->assertOk();
        $this->assertFalse((bool) $response->json('data.is_active'));
        $this->assertDatabaseHas('users', ['id' => $user->id, 'is_active' => false]);
    }

    public function test_destroy_deletes_user(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$user->id}");

        $response->assertNoContent();
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_store_rejects_invalid_is_active_value(): void
    {
        $payload = [
            'nip' => '19990101003',
            'name' => 'Reject Test',
            'role' => 'staff_humas',
            'password' => 'secretpassword',
            'is_active' => 'not-a-boolean',
        ];

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->postJson('/api/v1/admin/users', $payload);

        $response->assertStatus(422);
    }
}
