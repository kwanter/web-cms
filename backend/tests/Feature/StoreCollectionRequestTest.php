<?php

namespace Tests\Feature;

use App\Models\Collection;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StoreCollectionRequestTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutMiddleware(ValidateCsrfToken::class);
    }

    public function test_collection_name_is_required(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($admin)
            ->postJson('/api/v1/admin/collections', [
                'slug' => 'test-collection',
                'description' => 'A test description',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name']);
    }

    public function test_collection_slug_is_auto_generated_from_name(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($admin)
            ->postJson('/api/v1/admin/collections', [
                'name' => 'My Test Collection',
            ])
            ->assertStatus(201);

        $collection = Collection::latest()->first();
        $this->assertEquals('my-test-collection', $collection->slug);
    }

    public function test_collection_slug_can_be_provided_explicitly(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($admin)
            ->postJson('/api/v1/admin/collections', [
                'name' => 'My Test Collection',
                'slug' => 'custom-slug',
            ])
            ->assertStatus(201);

        $collection = Collection::latest()->first();
        $this->assertEquals('custom-slug', $collection->slug);
    }

    public function test_staff_humas_cannot_create_collections(): void
    {
        $staff = User::factory()->staff()->create();

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/collections', [
                'name' => 'Restricted Collection',
            ])
            ->assertForbidden();
    }
}
