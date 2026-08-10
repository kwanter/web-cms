<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserAuthzTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_create_admin_it_user_with_role_round_trip(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/users', [
                'nip' => '198501012010011001',
                'name' => 'Admin Dua',
                'role' => 'admin_it',
                'password' => 'StrongPass!234',
            ])
            ->assertCreated();

        $this->assertDatabaseHas('users', [
            'nip' => '198501012010011001',
            'role' => 'admin_it',
        ]);
    }

    public function test_admin_cannot_delete_own_account(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$admin->id}")
            ->assertStatus(422);

        $this->assertDatabaseHas('users', ['id' => $admin->id]);
    }

    public function test_admin_cannot_deactivate_own_account(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/users/{$admin->id}", [
                'is_active' => false,
            ])
            ->assertStatus(422);

        $this->assertDatabaseHas('users', ['id' => $admin->id, 'is_active' => true]);
    }

    public function test_admin_cannot_change_own_role(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/users/{$admin->id}", [
                'role' => 'staff_humas',
            ])
            ->assertStatus(422);

        $this->assertDatabaseHas('users', ['id' => $admin->id, 'role' => 'admin_it']);
    }

    public function test_admin_can_delete_another_admin_when_one_remains_active(): void
    {
        $adminA = User::factory()->admin()->create();
        $adminB = User::factory()->admin()->create();

        $this->actingAs($adminB, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$adminA->id}")
            ->assertStatus(204);

        $this->assertDatabaseMissing('users', ['id' => $adminA->id]);
    }

    public function test_audit_log_redacts_password_material(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/users', [
                'nip' => '198501012010011002',
                'name' => 'Korban Hash',
                'role' => 'staff_humas',
                'password' => 'VerySecretPass!123',
            ])
            ->assertCreated();

        $log = AuditLog::query()
            ->where('module', 'users')
            ->where('action_type', 'create')
            ->latest('id')
            ->first();

        $this->assertNotNull($log);
        $this->assertIsArray($log->changes_json);
        $changes = $log->changes_json;

        $this->assertSame('[REDACTED]', $changes['password'] ?? null);
        $json = json_encode($changes, JSON_THROW_ON_ERROR);
        $this->assertStringNotContainsString('VerySecretPass', $json);
        $this->assertStringNotContainsString('$2y$', $json);
    }

    public function test_login_rejects_malformed_nip(): void
    {
        $this->postJson('/api/v1/auth/login', [
            'nip' => 'not-a-nip',
            'password' => 'whatever123',
        ])->assertStatus(422)->assertJsonValidationErrors('nip');
    }

    public function test_user_create_rejects_malformed_nip(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/users', [
                'nip' => 'short',
                'name' => 'Bad NIP',
                'role' => 'staff_humas',
                'password' => 'StrongPass!234',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('nip');
    }
}
