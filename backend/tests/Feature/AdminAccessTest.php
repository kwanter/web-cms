<?php

namespace Tests\Feature;

use App\Filament\Pages\SiteSettings;
use App\Filament\Resources\Posts\PostResource;
use App\Filament\Resources\Users\UserResource;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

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

    public function test_staff_humas_cannot_access_users_or_settings_but_can_access_posts(): void
    {
        $staff = User::factory()->create([
            'role' => 'staff_humas',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($staff)
            ->get(PostResource::getUrl(panel: 'admin'))
            ->assertOk();

        $this->actingAs($staff)
            ->get(UserResource::getUrl(panel: 'admin'))
            ->assertForbidden();

        $this->actingAs($staff)
            ->get(SiteSettings::getUrl(panel: 'admin'))
            ->assertForbidden();
    }

    public function test_admin_it_can_access_users_and_settings(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->get(UserResource::getUrl(panel: 'admin'))
            ->assertOk();

        $this->actingAs($admin)
            ->get(SiteSettings::getUrl(panel: 'admin'))
            ->assertOk();
    }
}
