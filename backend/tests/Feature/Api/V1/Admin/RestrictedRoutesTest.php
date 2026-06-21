<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\Menu;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RestrictedRoutesTest extends TestCase
{
    use RefreshDatabase;

    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();
        $this->staff = User::factory()->create([
            'role' => 'staff_humas',
            'is_active' => true,
        ]);
    }

    public function test_staff_humas_cannot_create_menu(): void
    {
        $this->actingAs($this->staff, 'sanctum')
            ->postJson('/api/v1/admin/menus', [
                'label' => 'Test',
                'menu_location' => 'header',
                'url' => 'https://example.com',
            ])
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_update_menu(): void
    {
        $menu = Menu::factory()->create();

        $this->actingAs($this->staff, 'sanctum')
            ->putJson("/api/v1/admin/menus/{$menu->id}", [
                'label' => 'Hacked',
            ])
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_delete_menu(): void
    {
        $menu = Menu::factory()->create();

        $this->actingAs($this->staff, 'sanctum')
            ->deleteJson("/api/v1/admin/menus/{$menu->id}")
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_create_case_statistic(): void
    {
        $this->actingAs($this->staff, 'sanctum')
            ->postJson('/api/v1/admin/case-statistics', [
                'period' => '2026-01',
                'case_type' => 'pidana',
                'classification' => 'masuk',
                'count' => 10,
            ])
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_update_case_statistic(): void
    {
        $stat = CaseStatistic::factory()->create();

        $this->actingAs($this->staff, 'sanctum')
            ->putJson("/api/v1/admin/case-statistics/{$stat->id}", [
                'count' => 999,
            ])
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_delete_case_statistic(): void
    {
        $stat = CaseStatistic::factory()->create();

        $this->actingAs($this->staff, 'sanctum')
            ->deleteJson("/api/v1/admin/case-statistics/{$stat->id}")
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_update_application(): void
    {
        $app = Application::factory()->create();

        $this->actingAs($this->staff, 'sanctum')
            ->putJson("/api/v1/admin/applications/{$app->id}", [
                'name' => 'Hacked',
                'url_link' => 'https://evil.com',
            ])
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_delete_application(): void
    {
        $app = Application::factory()->create();

        $this->actingAs($this->staff, 'sanctum')
            ->deleteJson("/api/v1/admin/applications/{$app->id}")
            ->assertForbidden();
    }

    public function test_admin_it_can_manage_menus(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/menus', [
                'label' => 'Home',
                'menu_location' => 'header',
                'url' => 'https://example.com',
            ])
            ->assertCreated();
    }

    public function test_admin_it_can_manage_case_statistics(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/case-statistics', [
                'period' => '2026-01',
                'case_type' => 'pidana',
                'classification' => 'masuk',
                'count' => 10,
            ])
            ->assertCreated();
    }
}
