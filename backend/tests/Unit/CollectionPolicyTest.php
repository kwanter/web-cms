<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\Collection;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CollectionPolicyTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_view_any_collection(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->viewAny($admin));
    }

    public function test_staff_can_view_any_collection(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->viewAny($staff));
    }

    public function test_admin_can_view_specific_collection(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->view($admin, $collection));
    }

    public function test_staff_can_view_specific_collection(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->view($staff, $collection));
    }

    public function test_only_admin_can_create_collections(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $policy = new \App\Policies\CollectionPolicy();

        $this->assertTrue($policy->create($admin));
        $this->assertFalse($policy->create($staff));
    }

    public function test_only_admin_can_update_collections(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();

        $this->assertTrue($policy->update($admin, $collection));
        $this->assertFalse($policy->update($staff, $collection));
    }

    public function test_only_admin_can_delete_collections(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();

        $this->assertTrue($policy->delete($admin, $collection));
        $this->assertFalse($policy->delete($staff, $collection));
    }

    public function test_admin_can_add_media_to_collection(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->addMedia($admin, $collection));
    }

    public function test_staff_can_add_media_to_collection(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->addMedia($staff, $collection));
    }

    public function test_admin_can_remove_media_from_collection(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->removeMedia($admin, $collection));
    }

    public function test_staff_can_remove_media_from_collection(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $collection = Collection::factory()->create();

        $policy = new \App\Policies\CollectionPolicy();
        $this->assertTrue($policy->removeMedia($staff, $collection));
    }
}
