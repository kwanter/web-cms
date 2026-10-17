<?php

namespace Tests\Feature;

use App\Filament\Pages\CutoverControl;
use App\Filament\Pages\SiteSettings;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

/**
 * Filament is reduced to system-ops pages (SiteSettings, CutoverControl);
 * content CRUD moved to the Next.js dashboard. These tests pin the remaining
 * role gates on the Filament surface.
 */
class AdminAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_authenticate_with_nip(): void
    {
        User::factory()->create([
            'nip' => '198710102010011001',
            'password' => 'password',
            'role' => 'admin_it',
        ]);

        $this->assertTrue(Auth::attempt([
            'nip' => '198710102010011001',
            'password' => 'password',
        ]));
    }

    public function test_staff_humas_cannot_access_system_ops_pages(): void
    {
        $staff = User::factory()->create([
            'role' => 'staff_humas',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($staff)
            ->get(SiteSettings::getUrl(panel: 'admin'))
            ->assertForbidden();

        $this->actingAs($staff)
            ->get(CutoverControl::getUrl(panel: 'admin'))
            ->assertForbidden();
    }

    public function test_staff_humas_cannot_enter_filament_admin_panel(): void
    {
        $staff = User::factory()->create([
            'role' => 'staff_humas',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($staff)
            ->get('/admin')
            ->assertForbidden();
    }

    public function test_admin_it_can_access_system_ops_pages(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->get(SiteSettings::getUrl(panel: 'admin'))
            ->assertOk();

        $this->actingAs($admin)
            ->get(CutoverControl::getUrl(panel: 'admin'))
            ->assertOk();

        $this->actingAs($admin)
            ->get('/admin')
            ->assertOk();
    }
}
