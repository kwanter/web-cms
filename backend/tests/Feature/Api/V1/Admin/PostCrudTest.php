<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PostCrudTest extends TestCase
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

    public function test_can_list_posts(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->count(3)->create(['post_type' => 'post']);

        $response = $this->getJson('/api/v1/admin/posts');

        $response->assertOk();
        $this->assertCount(3, $response->json('data'));
    }

    public function test_can_filter_posts_by_status(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->count(2)->create([
            'post_type' => 'post',
            'status' => 'draft',
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/admin/posts?status=draft');

        $response->assertOk();
        $this->assertCount(2, $response->json('data'));
    }

    public function test_can_filter_posts_by_type_category(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->count(2)->create([
            'post_type' => 'post',
            'type_category' => 'pengumuman',
            'status' => 'published',
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'type_category' => 'pengumuman',
            'status' => 'draft',
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/admin/posts?type_category=pengumuman');

        $response->assertOk();
        $this->assertCount(3, $response->json('data'));
        foreach ($response->json('data') as $item) {
            $this->assertSame('pengumuman', $item['type_category']);
        }
        $this->assertSame([
            'published' => 2,
            'draft' => 1,
            'scheduled' => 0,
        ], $response->json('meta.counts'));
    }

    public function test_can_combine_type_category_and_status_filters(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->count(2)->create([
            'post_type' => 'post',
            'type_category' => 'pengumuman',
            'status' => 'published',
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'type_category' => 'pengumuman',
            'status' => 'draft',
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/admin/posts?type_category=pengumuman&status=draft');

        $response->assertOk();
        $this->assertCount(1, $response->json('data'));
        $this->assertSame('pengumuman', $response->json('data.0.type_category'));
        $this->assertSame('draft', $response->json('data.0.status'));
        $this->assertSame([
            'published' => 2,
            'draft' => 1,
            'scheduled' => 0,
        ], $response->json('meta.counts'));
    }

    public function test_can_search_posts(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->create([
            'post_type' => 'post',
            'title' => 'Unique keyword title',
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'title' => 'Another post',
        ]);

        $response = $this->getJson('/api/v1/admin/posts?search=keyword');

        $response->assertOk();
        $this->assertCount(1, $response->json('data'));
        $this->assertEquals('Unique keyword title', $response->json('data.0.title'));
    }

    public function test_can_create_post(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $payload = [
            'title' => 'Test Post Title',
            'slug' => 'test-post-title',
            'content' => '<p>Test content</p>',
            'status' => 'published',
            'type_category' => 'berita',
            'author_id' => $this->admin->id,
        ];

        $response = $this->postJson('/api/v1/admin/posts', $payload);

        $response->assertCreated()
            ->assertJsonFragment([
                'title' => 'Test Post Title',
                'slug' => 'test-post-title',
                'status' => 'published',
                'post_type' => 'post',
            ]);

        $this->assertDatabaseHas('posts', [
            'title' => 'Test Post Title',
            'slug' => 'test-post-title',
            'post_type' => 'post',
            'author_id' => $this->admin->id,
        ]);
    }

    public function test_can_show_post(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/admin/posts/'.$post->id);

        $response->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'title',
                    'slug',
                    'excerpt',
                    'content',
                    'post_type',
                    'type_category',
                    'status',
                    'author_id',
                    'author',
                    'featured_image_path',
                    'featured_image_disk',
                    'video_url',
                    'sync_to_gallery',
                    'is_featured',
                    'seo_title',
                    'seo_description',
                    'published_at',
                    'created_at',
                    'updated_at',
                    'deleted_at',
                    'media',
                ],
            ])
            ->assertJsonFragment([
                'id' => $post->id,
                'title' => $post->title,
            ]);
    }

    public function test_can_update_post(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $post = Post::factory()->create([
            'post_type' => 'post',
            'title' => 'Old Title',
        ]);

        $response = $this->putJson('/api/v1/admin/posts/'.$post->id, [
            'title' => 'Updated Title',
            'author_id' => $this->admin->id,
        ]);

        $response->assertOk()
            ->assertJsonFragment([
                'title' => 'Updated Title',
            ]);

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'title' => 'Updated Title',
        ]);
    }

    public function test_can_delete_post(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $post = Post::factory()->create([
            'post_type' => 'post',
        ]);

        $response = $this->deleteJson('/api/v1/admin/posts/'.$post->id);

        $response->assertNoContent();
        $this->assertSoftDeleted('posts', ['id' => $post->id]);
    }

    public function test_deleted_post_cascades_gallery_trash_expiry(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $post = Post::factory()->create(['post_type' => 'post']);
        GalleryItem::factory()->create(['source_post_id' => $post->id]);

        $this->deleteJson('/api/v1/admin/posts/'.$post->id)->assertNoContent();

        $item = GalleryItem::withTrashed()
            ->where('source_post_id', $post->id)
            ->first();

        $this->assertNotNull($item->deleted_at);
        $this->assertNotNull($item->trash_expires_at);
        $this->assertTrue($item->trash_expires_at->isFuture());
    }

    public function test_can_restore_post_with_cascaded_gallery_items(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $post = Post::factory()->create(['post_type' => 'post']);
        $item = GalleryItem::factory()->create(['source_post_id' => $post->id]);

        $post->delete();

        $response = $this->postJson('/api/v1/admin/posts/'.$post->id.'/restore');

        $response->assertOk()->assertJsonFragment(['id' => $post->id]);
        $this->assertDatabaseHas('posts', ['id' => $post->id, 'deleted_at' => null]);
        $this->assertDatabaseHas('gallery_items', [
            'id' => $item->id,
            'deleted_at' => null,
            'trash_expires_at' => null,
        ]);
    }

    public function test_staff_cannot_restore_post(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $this->actingAs($staff, 'sanctum');

        $post = Post::factory()->create(['post_type' => 'post']);
        $post->delete();

        $this->postJson('/api/v1/admin/posts/'.$post->id.'/restore')->assertForbidden();
    }

    public function test_restore_rejects_pages(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $page = Post::factory()->create(['post_type' => 'page']);
        $page->delete();

        $this->postJson('/api/v1/admin/posts/'.$page->id.'/restore')->assertNotFound();
    }

    public function test_stored_post_content_forces_noopener_on_target_blank(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $response = $this->postJson('/api/v1/admin/posts', [
            'title' => 'Link post',
            'slug' => 'link-post',
            'content' => '<p><a href="https://example.com" target="_blank">x</a></p>',
            'status' => 'draft',
        ]);

        $response->assertCreated();

        $stored = Post::query()->where('slug', 'link-post')->firstOrFail()->content;
        $this->assertStringContainsString('noopener', $stored);
        $this->assertStringContainsString('noreferrer', $stored);
    }

    public function test_pages_are_excluded(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->create([
            'post_type' => 'post',
            'title' => 'A post',
        ]);
        Post::factory()->create([
            'post_type' => 'page',
            'title' => 'A page',
        ]);

        $response = $this->getJson('/api/v1/admin/posts');

        $response->assertOk();
        $this->assertCount(1, $response->json('data'));
        $this->assertEquals('A post', $response->json('data.0.title'));
    }

    public function test_post_type_cannot_be_switched_via_update(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $post = Post::factory()->create([
            'post_type' => 'post',
            'title' => 'Original',
        ]);

        $this->putJson('/api/v1/admin/posts/'.$post->id, [
            'title' => 'Updated',
            'post_type' => 'page',
        ])->assertOk();

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'post_type' => 'post',
        ]);
    }

    public function test_unauthenticated_returns_401(): void
    {
        $response = $this->getJson('/api/v1/admin/posts');

        $response->assertUnauthorized();
    }

    public function test_update_ignores_author_id_transfer(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $other = User::factory()->create(['role' => 'staff_humas']);
        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $this->admin->id,
        ]);

        $this->putJson('/api/v1/admin/posts/'.$post->id, [
            'title' => 'Ownership stays put',
            'author_id' => $other->id,
        ])->assertOk();

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'author_id' => $this->admin->id,
        ]);
    }

    public function test_duplicate_creates_draft_copy_owned_by_actor(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'author_id' => $this->admin->id,
        ]);

        $response = $this->postJson('/api/v1/admin/posts/'.$post->id.'/duplicate');

        $response->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.author_id', $this->admin->id);

        $this->assertDatabaseHas('posts', [
            'id' => $response->json('data.id'),
            'status' => 'draft',
        ]);
    }
}
