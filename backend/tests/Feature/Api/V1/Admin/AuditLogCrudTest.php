<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuditLogCrudTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_it_can_list_audit_logs(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        AuditLog::create([
            'user_id' => $admin->id,
            'action_type' => 'create',
            'module' => 'posts',
            'record_type' => 'post',
            'record_id' => 1,
        ]);

        $response = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/audit-logs');

        $response->assertOk()
            ->assertJsonStructure(['data', 'links', 'meta']);

        // User::factory() creation itself is audited — assert ours is present.
        $ours = collect($response->json('data'))->firstWhere('module', 'posts');
        $this->assertNotNull($ours);
        $this->assertSame('create', $ours['action_type']);
    }

    public function test_admin_it_can_filter_audit_logs(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        AuditLog::create([
            'user_id' => $admin->id,
            'action_type' => 'create',
            'module' => 'posts',
            'record_type' => 'post',
            'record_id' => 1,
        ]);
        AuditLog::create([
            'user_id' => $admin->id,
            'action_type' => 'delete',
            'module' => 'menus',
            'record_type' => 'menu',
            'record_id' => 2,
        ]);

        $response = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/audit-logs?module=posts');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.module', 'posts');
    }

    public function test_admin_it_can_show_audit_log(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $log = AuditLog::create([
            'user_id' => $admin->id,
            'action_type' => 'update',
            'module' => 'settings',
            'record_type' => 'setting',
            'record_id' => 3,
        ]);

        $response = $this->actingAs($admin, 'sanctum')->getJson("/api/v1/admin/audit-logs/{$log->id}");

        $response->assertOk()
            ->assertJsonPath('data.id', $log->id)
            ->assertJsonPath('data.module', 'settings');
    }

    public function test_staff_humas_cannot_access_audit_logs(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $admin = User::factory()->create(['role' => 'admin_it']);
        $log = AuditLog::create([
            'user_id' => $admin->id,
            'action_type' => 'create',
            'module' => 'posts',
            'record_type' => 'post',
            'record_id' => 1,
        ]);

        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/admin/audit-logs')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->getJson("/api/v1/admin/audit-logs/{$log->id}")->assertForbidden();
    }

    public function test_unauthenticated_user_cannot_access_audit_logs(): void
    {
        $this->getJson('/api/v1/admin/audit-logs')->assertUnauthorized();
    }
}
