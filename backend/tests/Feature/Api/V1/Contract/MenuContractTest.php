<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\Menu;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Pins the admin Menu wire shape (MenuResource).
 *
 * Frontend mirror: frontend/src/lib/cms-admin-types.ts (AdminMenu).
 * If this test fails, the API contract changed — update BOTH sides.
 */
class MenuContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_admin_menu_index_wire_shape(): void
    {
        $parent = Menu::factory()->create(['menu_location' => 'header']);
        Menu::factory()->create([
            'menu_location' => 'header',
            'parent_id' => $parent->id,
        ]);

        $response = $this->getJson('/api/v1/admin/menus');

        $response->assertOk();
        $item = $response->json('data.0');

        $this->assertSame(
            [
                'children', 'created_at', 'id', 'is_active', 'label', 'link_type',
                'linked_post_id', 'menu_location', 'parent_id', 'route_name',
                'sort_order', 'target', 'updated_at', 'url',
            ],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertIsBool($item['is_active']);
        $this->assertNull($item['parent_id']);
        $this->assertIsArray($item['children']);
        $this->assertCount(1, $item['children']);
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
