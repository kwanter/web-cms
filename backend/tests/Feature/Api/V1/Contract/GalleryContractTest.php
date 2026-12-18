<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\GalleryItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Pins the admin Gallery wire shape (GalleryItemResource).
 *
 * Frontend mirror: frontend/src/lib/cms-admin-types.ts (AdminGalleryItem).
 * If this test fails, the API contract changed — update BOTH sides.
 */
class GalleryContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_admin_gallery_index_wire_shape(): void
    {
        GalleryItem::factory()->create();

        $response = $this->getJson('/api/v1/admin/gallery');

        $response->assertOk();
        $item = $response->json('data.0');

        $this->assertSame(
            [
                'created_at', 'deleted_at', 'disk', 'embed_url', 'file_path', 'id',
                'is_active', 'is_featured', 'media_file_id', 'media_type', 'mime_type',
                'published_at', 'size', 'sort_order', 'source_post_id', 'thumbnail_path',
                'title', 'trash_expires_at', 'updated_at', 'url', 'video_category',
            ],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertIsBool($item['is_active']);
        $this->assertIsBool($item['is_featured']);
        $this->assertNull($item['deleted_at']);
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
