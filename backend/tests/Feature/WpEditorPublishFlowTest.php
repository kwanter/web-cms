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

    public function test_wp_editor_cannot_schedule_without_a_publish_date(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/posts', [
            'title' => 'Scheduled Without Date',
            'slug' => 'scheduled-without-date',
            'content' => '<p>Belum ada jadwal.</p>',
            'status' => 'scheduled',
            'type_category' => 'berita',
            'published_at' => null,
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['published_at']);

        $this->assertDatabaseMissing('posts', ['slug' => 'scheduled-without-date']);
    }

    public function test_wp_editor_can_schedule_with_a_publish_date(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/posts', [
            'title' => 'Scheduled With Date',
            'slug' => 'scheduled-with-date',
            'content' => '<p>Terjadwal.</p>',
            'status' => 'scheduled',
            'type_category' => 'berita',
            'published_at' => '2026-06-01 08:00:00',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.status', 'scheduled')
            ->assertJsonPath('data.published_at', '2026-06-01T08:00:00+08:00');

        $this->assertDatabaseHas('posts', [
            'slug' => 'scheduled-with-date',
            'status' => 'scheduled',
            'published_at' => '2026-06-01 08:00:00',
        ]);
    }

    public function test_wp_editor_reschedule_update_reuses_the_stored_date(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => Carbon::parse('2026-06-01 08:00:00'),
            'author_id' => $this->admin->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/posts/{$post->id}", [
            'title' => 'Judul Baru',
            'status' => 'scheduled',
            'published_at' => null,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.status', 'scheduled')
            ->assertJsonPath('data.published_at', '2026-06-01T08:00:00+08:00');

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'status' => 'scheduled',
            'published_at' => '2026-06-01 08:00:00',
        ]);
    }

    public function test_wp_editor_publishing_a_scheduled_record_clamps_a_future_date(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => Carbon::parse('2026-06-01 08:00:00'),
            'author_id' => $this->admin->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/posts/{$post->id}", [
            'status' => 'published',
            'published_at' => '2026-06-01 08:00:00',
        ]);

        // scopePublished() hides future dates, so keeping the planned date would
        // leave a "published" row invisible on the public site.
        $response->assertOk()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.published_at', '2026-05-16T12:00:00+08:00');

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'status' => 'published',
            'published_at' => '2026-05-16 12:00:00',
        ]);
    }

    public function test_wp_editor_date_only_update_keeps_the_scheduled_date(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => Carbon::parse('2026-06-01 08:00:00'),
            'author_id' => $this->admin->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/posts/{$post->id}", [
            'published_at' => null,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.status', 'scheduled')
            ->assertJsonPath('data.published_at', '2026-06-01T08:00:00+08:00');
    }

    public function test_wp_editor_date_only_update_cannot_leave_a_scheduled_row_without_a_date(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => null,
            'author_id' => $this->admin->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/posts/{$post->id}", [
            'title' => 'Judul Tanpa Tanggal',
        ]);

        $response->assertStatus(422)->assertJsonValidationErrors(['published_at']);

        $this->assertDatabaseHas('posts', ['id' => $post->id, 'title' => $post->title]);
    }
}
