<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\User;
use App\Services\HomepageService;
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

    public function test_homepage_video_categories(): void
    {
        $this->actingAs($this->user, 'sanctum');
        $payload = [
            'title' => 'Film', 'media_type' => 'youtube_embed', 'is_active' => true,
            'video_category' => 'ptsp', 'embed_url' => 'https://youtu.be/abcdefghijk',
        ];
        foreach ([['media_type' => 'image'], ['video_category' => 'unknown']] as $invalid) {
            $this->postJson('/api/v1/admin/gallery', $invalid + $payload)
                ->assertUnprocessable()->assertJsonValidationErrors('video_category');
        }
        $this->postJson('/api/v1/admin/gallery', $payload)->assertCreated()->assertJsonPath('video_category', 'ptsp');
        $item = GalleryItem::firstOrFail();
        GalleryItem::factory()->count(9)->create(['is_active' => true, 'is_featured' => true]);
        $upload = GalleryItem::create([
            'title' => 'Upload', 'media_type' => 'video_upload', 'is_active' => true,
            'file_path' => 'film.mp4', 'video_category' => 'zona_integritas',
        ]);
        GalleryItem::create(['is_active' => false, 'is_featured' => true, 'title' => 'Hidden'] + $payload);
        GalleryItem::create(['published_at' => now()->addDay(), 'is_featured' => true, 'title' => 'Future'] + $payload);
        GalleryItem::create(['sort_order' => 10, 'title' => 'Second choice'] + $payload);

        $videos = app(HomepageService::class)->make()['gallery'];
        $this->assertCount(2, $videos);
        $this->assertSame('Film', $videos[0]['title']);
        $this->assertSame('ptsp', $videos[0]['video_category']);
        $this->assertSame($upload->url, $videos[1]['file_url']);
        $this->putJson("/api/v1/admin/gallery/{$item->id}", ['title' => 'Edited'])
            ->assertOk()->assertJsonPath('video_category', 'ptsp');
        $this->putJson("/api/v1/admin/gallery/{$item->id}", ['video_category' => null])
            ->assertOk()->assertJsonPath('video_category', null);
        $this->putJson("/api/v1/admin/gallery/{$upload->id}", ['media_type' => 'image'])
            ->assertOk()->assertJsonPath('video_category', null);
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

    public function test_admin_it_can_restore_trashed_gallery_item(): void
    {
        $item = GalleryItem::create(['title' => 'Restorable', 'media_type' => 'image', 'is_active' => true]);
        $item->delete();
        $this->assertSoftDeleted('gallery_items', ['id' => $item->id]);

        $response = $this->actingAs($this->user, 'sanctum')
            ->postJson("/api/v1/admin/gallery/{$item->id}/restore");

        // Restore returns the resource via response()->json() (unwrapped, like
        // MediaFileController::restore), so fields are at the JSON root.
        $response->assertOk()
            ->assertJsonPath('id', $item->id)
            ->assertJsonPath('title', 'Restorable');

        $this->assertDatabaseHas('gallery_items', ['id' => $item->id, 'deleted_at' => null]);
    }

    public function test_staff_can_restore_trashed_gallery_item(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $item = GalleryItem::create(['title' => 'Staff Restore', 'media_type' => 'image', 'is_active' => true]);
        $item->delete();

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/gallery/{$item->id}/restore")
            ->assertOk()
            ->assertJsonPath('id', $item->id);

        $this->assertDatabaseHas('gallery_items', ['id' => $item->id, 'deleted_at' => null]);
    }

    public function test_index_is_active_filter_parses_string_booleans(): void
    {
        GalleryItem::create(['title' => 'Active Item', 'media_type' => 'image', 'is_active' => true]);
        GalleryItem::create(['title' => 'Inactive Item', 'media_type' => 'image', 'is_active' => false]);

        // String "0" must filter to inactive records — (bool) '0' style casts would invert this.
        $this->actingAs($this->user, 'sanctum')
            ->getJson('/api/v1/admin/gallery?is_active=0')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Inactive Item');

        $this->actingAs($this->user, 'sanctum')
            ->getJson('/api/v1/admin/gallery?is_active=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Active Item');

        // Present-but-empty param is treated as false, not ignored.
        $this->actingAs($this->user, 'sanctum')
            ->getJson('/api/v1/admin/gallery?is_active=')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Inactive Item');
    }

    public function test_restore_returns_404_for_force_deleted_gallery_item(): void
    {
        $item = GalleryItem::create(['title' => 'Force Deleted', 'media_type' => 'image', 'is_active' => true]);
        $item->forceDelete();

        $this->actingAs($this->user, 'sanctum')
            ->postJson("/api/v1/admin/gallery/{$item->id}/restore")
            ->assertNotFound();
    }
}
