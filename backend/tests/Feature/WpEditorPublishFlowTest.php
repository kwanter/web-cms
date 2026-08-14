<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class WpEditorPublishFlowTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        Carbon::setTestNow(Carbon::parse('2026-05-16 12:00:00'));

        $this->admin = User::factory()->create([
            'role' => 'admin_it',
        ]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }

    public function test_wp_editor_can_publish_new_post_with_publish_timestamp(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/posts', [
            'title' => 'Published WP Post',
            'slug' => 'published-wp-post',
            'content' => '<p>Published content.</p>',
            'status' => 'published',
            'type_category' => 'berita',
            'published_at' => null,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.published_at', '2026-05-16T12:00:00+08:00');

        $this->assertDatabaseHas('posts', [
            'slug' => 'published-wp-post',
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => '2026-05-16 12:00:00',
        ]);
    }

    public function test_wp_editor_can_publish_new_page_with_publish_timestamp(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/pages', [
            'title' => 'Published WP Page',
            'slug' => 'published-wp-page',
            'content' => '<p>Published page.</p>',
            'status' => 'published',
            'published_at' => null,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.published_at', '2026-05-16T12:00:00+08:00');

        $this->assertDatabaseHas('posts', [
            'slug' => 'published-wp-page',
            'post_type' => 'page',
            'status' => 'published',
            'published_at' => '2026-05-16 12:00:00',
        ]);
    }

    public function test_wp_editor_can_publish_existing_draft_post_with_publish_timestamp(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'draft',
            'published_at' => null,
            'author_id' => $this->admin->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/posts/{$post->id}", [
            'title' => $post->title,
            'slug' => $post->slug,
            'content' => $post->content,
            'status' => 'published',
            'type_category' => 'berita',
            'published_at' => null,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.published_at', '2026-05-16T12:00:00+08:00');

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'status' => 'published',
            'published_at' => '2026-05-16 12:00:00',
        ]);
    }

    public function test_wp_editor_update_published_post_preserves_original_publish_timestamp(): void
    {
        $publishedAt = Carbon::parse('2026-05-10 09:30:00');
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => $publishedAt,
            'author_id' => $this->admin->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/posts/{$post->id}", [
            'title' => 'Updated Published Post',
            'slug' => $post->slug,
            'content' => $post->content,
            'status' => 'published',
            'type_category' => 'berita',
            'published_at' => null,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.published_at', '2026-05-10T09:30:00+08:00');

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'title' => 'Updated Published Post',
            'published_at' => '2026-05-10 09:30:00',
        ]);
    }

    public function test_wp_editor_draft_save_clears_publish_timestamp(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'page',
            'status' => 'published',
            'published_at' => Carbon::parse('2026-05-10 09:30:00'),
            'author_id' => $this->admin->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/pages/{$post->id}", [
            'title' => $post->title,
            'slug' => $post->slug,
            'content' => $post->content,
            'status' => 'draft',
            'published_at' => null,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.published_at', null);

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'status' => 'draft',
            'published_at' => null,
        ]);
    }
}
