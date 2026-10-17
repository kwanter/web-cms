<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Collection;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StaffHumasAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_staff_humas_can_access_the_approved_admin_areas(): void
    {
        $staff = User::factory()->staff()->create();
        $this->actingAs($staff, 'sanctum');

        $this->getJson('/api/v1/admin/posts')->assertOk();
        $this->getJson('/api/v1/admin/gallery')->assertOk();
        $this->getJson('/api/v1/admin/media-files')->assertOk();
        $this->getJson('/api/v1/admin/collections')->assertOk();
        $this->postJson('/api/v1/admin/uploads/image')->assertUnprocessable();
        $this->postJson('/api/v1/admin/uploads/attachment')->assertUnprocessable();
    }

    public function test_staff_humas_cannot_access_pages_or_other_admin_areas(): void
    {
        $staff = User::factory()->staff()->create();
        $this->actingAs($staff, 'sanctum');

        $this->getJson('/api/v1/admin/pages')->assertForbidden();
        $this->getJson('/api/v1/admin/dashboard/stats')->assertForbidden();
        $this->getJson('/api/v1/admin/surveys')->assertForbidden();
        $this->getJson('/api/v1/admin/menus')->assertForbidden();
    }

    public function test_staff_humas_can_read_but_not_mutate_collections(): void
    {
        $collection = Collection::factory()->create();
        $staff = User::factory()->staff()->create();
        $this->actingAs($staff, 'sanctum');

        $this->getJson('/api/v1/admin/collections')->assertOk();
        $this->getJson("/api/v1/admin/collections/{$collection->id}")->assertOk();
        $this->getJson("/api/v1/admin/collections/{$collection->id}/media")->assertOk();
        $this->postJson('/api/v1/admin/collections', [
            'name' => 'Humas',
            'slug' => 'humas',
        ])->assertForbidden();
        $this->putJson("/api/v1/admin/collections/{$collection->id}", [
            'name' => 'Updated collection',
        ])->assertForbidden();
        $this->deleteJson("/api/v1/admin/collections/{$collection->id}")->assertForbidden();
        $this->postJson("/api/v1/admin/collections/{$collection->id}/media", [
            'media_ids' => [1],
        ])->assertForbidden();
        $this->deleteJson("/api/v1/admin/collections/{$collection->id}/media", [
            'media_id' => 1,
        ])->assertForbidden();
    }

    public function test_admin_it_keeps_page_and_collection_write_access(): void
    {
        $admin = User::factory()->admin()->create();
        $this->actingAs($admin, 'sanctum');

        $this->getJson('/api/v1/admin/pages')->assertOk();
        $this->postJson('/api/v1/admin/collections', [
            'name' => 'Humas',
            'slug' => 'humas',
        ])->assertCreated();
    }
}
