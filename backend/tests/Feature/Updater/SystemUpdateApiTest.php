<?php

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SystemUpdateApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_it_can_view_update_history(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);
        SystemUpdate::create(['version' => '1.0.1', 'status' => 'completed', 'channel' => 'stable']);
        $this->actingAs($user)->getJson('/api/v1/admin/system-updates')->assertOk()->assertJsonPath('data.0.version', '1.0.1');
    }

    public function test_staff_humas_cannot_access_updates(): void
    {
        $user = User::factory()->create(['role' => 'staff_humas']);
        $this->actingAs($user)->getJson('/api/v1/admin/system-updates')->assertForbidden();
    }
}
