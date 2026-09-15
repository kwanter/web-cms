<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Http\Resources\Api\V1\Admin\MenuResource;
use App\Models\Menu;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MenuCrudTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create([
            'role' => 'admin_it',
        ]);
    }

    public function test_can_list_menus_as_tree(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $parent = Menu::factory()->create([
            'label' => 'Parent Menu',
            'menu_location' => 'header',
            'sort_order' => 0,
            'link_type' => 'route',
            'url' => '/parent',
        ]);

        $child = Menu::factory()->create([
            'label' => 'Child Menu',
            'menu_location' => 'header',
            'parent_id' => $parent->id,
            'sort_order' => 0,
            'link_type' => 'route',
            'url' => '/child',
        ]);

        $response = $this->getJson('/api/v1/admin/menus');

        $response->assertOk()
            ->assertJsonStructure([
                'data' => [
                    '*' => [
                        'id',
                        'parent_id',
                        'label',
                        'url',
                        'target',
                        'menu_location',
                        'link_type',
                        'route_name',
                        'linked_post_id',
                        'sort_order',
                        'is_active',
                        'children',
                        'created_at',
                        'updated_at',
                    ],
                ],
            ])
            ->assertJsonPath('data.0.id', $parent->id)
            ->assertJsonPath('data.0.label', 'Parent Menu')
            ->assertJsonPath('data.0.children.0.id', $child->id)
            ->assertJsonPath('data.0.children.0.label', 'Child Menu');
    }

    public function test_can_create_menu(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $payload = [
            'label' => 'New Menu',
            'menu_location' => 'header',
            'url' => 'https://example.com/new-menu',
        ];

        $response = $this->postJson('/api/v1/admin/menus', $payload);

        $response->assertCreated()
            ->assertJsonFragment([
                'label' => 'New Menu',
                'menu_location' => 'header',
                'url' => 'https://example.com/new-menu',
            ]);

        $this->assertDatabaseHas('menus', [
            'label' => 'New Menu',
            'menu_location' => 'header',
            'url' => 'https://example.com/new-menu',
        ]);
    }

    public function test_can_update_menu(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $menu = Menu::factory()->create([
            'label' => 'Old Label',
            'menu_location' => 'header',
            'url' => '/old',
            'link_type' => 'route',
        ]);

        $response = $this->putJson('/api/v1/admin/menus/'.$menu->id, [
            'label' => 'Updated Label',
        ]);

        $response->assertOk()
            ->assertJsonFragment([
                'label' => 'Updated Label',
            ]);

        $this->assertDatabaseHas('menus', [
            'id' => $menu->id,
            'label' => 'Updated Label',
        ]);
    }

    public function test_rejects_url_missing_required_prefix(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $payload = [
            'label' => 'Bad URL',
            'menu_location' => 'header',
            'url' => 'halaman-tanpa-leading-slash',
        ];

        $response = $this->postJson('/api/v1/admin/menus', $payload);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['url']);
    }

    public function test_accepts_relative_url_with_leading_slash(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $payload = [
            'label' => 'Relative',
            'menu_location' => 'header',
            'url' => '/halaman/tentang',
        ];

        $response = $this->postJson('/api/v1/admin/menus', $payload);

        $response->assertCreated()
            ->assertJsonFragment(['url' => '/halaman/tentang']);
    }

    public function test_accepts_url_update_with_relative_path(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $menu = Menu::factory()->create([
            'label' => 'Old',
            'menu_location' => 'header',
            'url' => '/old',
            'link_type' => 'route',
        ]);

        $response = $this->putJson('/api/v1/admin/menus/'.$menu->id, [
            'label' => 'New',
            'url' => '/halaman/kontak',
        ]);

        $response->assertOk()
            ->assertJsonFragment(['url' => '/halaman/kontak']);
    }

    public function test_accepts_hash_self_link_url(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $response = $this->postJson('/api/v1/admin/menus', [
            'label' => 'Layanan',
            'menu_location' => 'header',
            'url' => '#',
        ]);

        $response->assertCreated()
            ->assertJsonFragment(['url' => '#']);

        $menu = Menu::query()->where('label', 'Layanan')->firstOrFail();

        $this->putJson('/api/v1/admin/menus/'.$menu->id, [
            'label' => 'Layanan',
            'url' => '#layanan',
        ])->assertOk()
            ->assertJsonFragment(['url' => '#layanan']);
    }

    public function test_can_delete_menu_with_children(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $parent = Menu::factory()->create([
            'label' => 'Parent',
            'menu_location' => 'header',
            'url' => '/parent',
            'link_type' => 'route',
        ]);

        $child = Menu::factory()->create([
            'label' => 'Child',
            'menu_location' => 'header',
            'parent_id' => $parent->id,
            'url' => '/child',
            'link_type' => 'route',
        ]);

        $response = $this->deleteJson('/api/v1/admin/menus/'.$parent->id);

        $response->assertNoContent();
        $this->assertDatabaseMissing('menus', ['id' => $parent->id]);
        $this->assertDatabaseMissing('menus', ['id' => $child->id]);
    }

    public function test_can_reorder_menus(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $menuA = Menu::factory()->create([
            'label' => 'Menu A',
            'menu_location' => 'header',
            'sort_order' => 0,
            'url' => '/a',
            'link_type' => 'route',
        ]);

        $menuB = Menu::factory()->create([
            'label' => 'Menu B',
            'menu_location' => 'header',
            'sort_order' => 1,
            'url' => '/b',
            'link_type' => 'route',
        ]);

        $payload = [
            'items' => [
                ['id' => $menuA->id, 'sort_order' => 2, 'parent_id' => null],
                ['id' => $menuB->id, 'sort_order' => 1, 'parent_id' => $menuA->id],
            ],
        ];

        $response = $this->putJson('/api/v1/admin/menus/reorder', $payload);

        $response->assertOk()
            ->assertJson([
                'message' => 'Menu order updated successfully',
            ]);

        $this->assertDatabaseHas('menus', [
            'id' => $menuA->id,
            'sort_order' => 2,
            'parent_id' => null,
        ]);

        $this->assertDatabaseHas('menus', [
            'id' => $menuB->id,
            'sort_order' => 1,
            'parent_id' => $menuA->id,
        ]);
    }

    public function test_reorder_without_parent_id_preserves_parent(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $parent = Menu::factory()->create([
            'label' => 'Parent',
            'menu_location' => 'header',
            'sort_order' => 0,
            'url' => '/parent',
            'link_type' => 'route',
            'parent_id' => null,
        ]);

        $childA = Menu::factory()->create([
            'label' => 'Child A',
            'menu_location' => 'header',
            'sort_order' => 0,
            'url' => '/child-a',
            'link_type' => 'route',
            'parent_id' => $parent->id,
        ]);

        $childB = Menu::factory()->create([
            'label' => 'Child B',
            'menu_location' => 'header',
            'sort_order' => 1,
            'url' => '/child-b',
            'link_type' => 'route',
            'parent_id' => $parent->id,
        ]);

        // Reorder children without sending parent_id — legacy caller pattern
        $payload = [
            'items' => [
                ['id' => $childA->id, 'sort_order' => 1],
                ['id' => $childB->id, 'sort_order' => 0],
            ],
        ];

        $response = $this->putJson('/api/v1/admin/menus/reorder', $payload);

        $response->assertOk();

        $this->assertDatabaseHas('menus', [
            'id' => $childA->id,
            'sort_order' => 1,
            'parent_id' => $parent->id,
        ]);

        $this->assertDatabaseHas('menus', [
            'id' => $childB->id,
            'sort_order' => 0,
            'parent_id' => $parent->id,
        ]);
    }

    public function test_reorder_rejects_self_parenting(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $menu = Menu::factory()->create([
            'label' => 'Menu Self',
            'menu_location' => 'header',
            'sort_order' => 0,
            'url' => '/self',
            'link_type' => 'route',
        ]);

        $payload = [
            'items' => [
                ['id' => $menu->id, 'sort_order' => 0, 'parent_id' => $menu->id],
            ],
        ];

        $this->putJson('/api/v1/admin/menus/reorder', $payload)
            ->assertStatus(422)
            ->assertJsonPath('message', 'Menu tidak boleh menjadi induk dari dirinya sendiri.');

        $this->assertDatabaseHas('menus', [
            'id' => $menu->id,
            'parent_id' => null,
        ]);
    }

    public function test_reorder_rejects_two_node_cycle(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $menuA = Menu::factory()->create([
            'label' => 'Menu A',
            'menu_location' => 'header',
            'sort_order' => 0,
            'url' => '/a',
            'link_type' => 'route',
        ]);

        $menuB = Menu::factory()->create([
            'label' => 'Menu B',
            'menu_location' => 'header',
            'sort_order' => 1,
            'url' => '/b',
            'link_type' => 'route',
        ]);

        // A→B, B→A in the same batch — a cycle that's not self-parenting
        $payload = [
            'items' => [
                ['id' => $menuA->id, 'sort_order' => 0, 'parent_id' => $menuB->id],
                ['id' => $menuB->id, 'sort_order' => 1, 'parent_id' => $menuA->id],
            ],
        ];

        $this->putJson('/api/v1/admin/menus/reorder', $payload)
            ->assertStatus(422)
            ->assertJsonPath('message', 'Deteksi siklus pada menu — parent_id membentuk lingkaran.');

        // Neither menu's parent should have changed
        $this->assertDatabaseHas('menus', ['id' => $menuA->id, 'parent_id' => null]);
        $this->assertDatabaseHas('menus', ['id' => $menuB->id, 'parent_id' => null]);
    }

    public function test_update_rejects_cycle_via_parent_id(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $parent = Menu::factory()->create([
            'label' => 'Parent',
            'menu_location' => 'header',
            'sort_order' => 0,
            'url' => '/parent',
            'link_type' => 'route',
            'parent_id' => null,
        ]);

        $child = Menu::factory()->create([
            'label' => 'Child',
            'menu_location' => 'header',
            'sort_order' => 0,
            'url' => '/child',
            'link_type' => 'route',
            'parent_id' => $parent->id,
        ]);

        // Setting parent's parent_id to child creates a cycle
        $this->putJson("/api/v1/admin/menus/{$parent->id}", [
            'parent_id' => $child->id,
        ])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Deteksi siklus pada menu — parent_id membentuk lingkaran.');

        $this->assertDatabaseHas('menus', ['id' => $parent->id, 'parent_id' => null]);
    }

    public function test_menu_resource_serializes_ids_as_integers(): void
    {
        $menu = new Menu;
        $menu->setRawAttributes([
            'id' => 1,
            'parent_id' => '1',
            'linked_post_id' => '2',
            'sort_order' => '5',
            'label' => 'Test',
            'url' => '/test',
            'menu_location' => 'header',
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $resolved = (new MenuResource($menu))->resolve();

        $this->assertIsInt($resolved['parent_id']);
        $this->assertIsInt($resolved['linked_post_id']);
        $this->assertIsInt($resolved['sort_order']);
    }
}
