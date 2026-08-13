<?php

namespace Tests\Feature\Api\V1\Admin;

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
}
