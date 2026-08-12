<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GalleryCrudTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'role' => 'admin_it',
            'password' => bcrypt('password'),
        ]);
    }

    public function test_can_list_gallery_items(): void
    {
        GalleryItem::create(['title' => 'Item 1', 'media_type' => 'image', 'is_active' => true]);
        GalleryItem::create(['title' => 'Item 2', 'media_type' => 'video_upload', 'is_active' => true]);
        GalleryItem::create(['title' => 'Item 3', 'media_type' => 'image', 'is_active' => false]);

        $response = $this->actingAs($this->user, 'sanctum')->getJson('/api/v1/admin/gallery');

        $response->assertOk()
            ->assertJsonCount(3, 'data');
    }

    public function test_can_create_gallery_item(): void
    {
        $payload = [
            'title' => 'New Gallery Item',
            'media_type' => 'image',
            'is_active' => true,
            'embed_url' => 'https://example.com/test.jpg',
        ];

        $response = $this->actingAs($this->user, 'sanctum')->postJson('/api/v1/admin/gallery', $payload);

        $response->assertCreated();
        $this->assertDatabaseHas('gallery_items', $payload);
    }

    public function test_can_show_gallery_item(): void
    {
        $item = GalleryItem::create(['title' => 'Show Item', 'media_type' => 'image', 'is_active' => true]);

        $response = $this->actingAs($this->user, 'sanctum')->getJson("/api/v1/admin/gallery/{$item->id}");

        $response->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'title',
                    'media_type',
                    'file_path',
                    'disk',
                    'thumbnail_path',
                    'embed_url',
                    'source_post_id',
                    'is_featured',
                    'is_active',
                    'published_at',
                    'sort_order',
                    'created_at',
                    'updated_at',
                ],
            ])
            ->assertJsonPath('data.id', $item->id)
            ->assertJsonPath('data.title', $item->title);
    }

    public function test_can_list_trashed_gallery_items_without_binding_trash_as_id(): void
    {
        $trashed = GalleryItem::create(['title' => 'Trash Item', 'media_type' => 'image', 'is_active' => true]);
        GalleryItem::create(['title' => 'Active Item', 'media_type' => 'image', 'is_active' => true]);
        $trashed->delete();

        $response = $this->actingAs($this->user, 'sanctum')->getJson('/api/v1/admin/gallery/trash');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $trashed->id)
            ->assertJsonPath('data.0.title', 'Trash Item');
    }

    public function test_can_update_gallery_item(): void
    {
        $item = GalleryItem::create(['title' => 'Old Title', 'media_type' => 'image', 'is_active' => true]);

        $payload = [
            'title' => 'Updated Title',
            'media_type' => 'image',
            'is_active' => true,
        ];

        $response = $this->actingAs($this->user, 'sanctum')->putJson("/api/v1/admin/gallery/{$item->id}", $payload);

        $response->assertOk();
        $this->assertDatabaseHas('gallery_items', array_merge(['id' => $item->id], $payload));
    }

    public function test_can_delete_gallery_item(): void
    {
        $item = GalleryItem::create(['title' => 'Delete Item', 'media_type' => 'image', 'is_active' => true]);

        $response = $this->actingAs($this->user, 'sanctum')->deleteJson("/api/v1/admin/gallery/{$item->id}?force=true");

        $response->assertNoContent();
        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
    }

    public function test_staff_cannot_soft_delete_gallery_item(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $item = GalleryItem::create(['title' => 'Staff Target', 'media_type' => 'image', 'is_active' => true]);

        $this->actingAs($staff, 'sanctum')
            ->deleteJson("/api/v1/admin/gallery/{$item->id}")
            ->assertStatus(403);

        $this->assertDatabaseHas('gallery_items', ['id' => $item->id, 'deleted_at' => null]);
    }
}
