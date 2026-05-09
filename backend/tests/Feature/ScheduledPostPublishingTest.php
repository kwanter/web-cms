<?php

namespace Tests\Feature;

use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class ScheduledPostPublishingTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_scheduled_post_not_visible_in_public_api(): void
    {
        Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => now()->addDay(),
        ]);

        $response = $this->signedGetJson('/api/v1/public/posts');

        $response->assertOk();
        $this->assertCount(0, $response->json('data'));
    }

    public function test_publish_scheduled_command_promotes_due_posts(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => now()->subMinute(),
        ]);

        $this->artisan('posts:publish-scheduled');

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'status' => 'published',
        ]);
    }

    public function test_published_post_remains_published(): void
    {
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => now()->subDay(),
        ]);

        $this->artisan('posts:publish-scheduled');

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'status' => 'published',
        ]);
    }

    public function test_only_due_posts_are_promoted(): void
    {
        $duePost = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => now()->subMinute(),
        ]);
        $futurePost = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'published_at' => now()->addDay(),
        ]);
        $draftPost = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'draft',
            'published_at' => null,
        ]);

        $this->artisan('posts:publish-scheduled');

        $this->assertDatabaseHas('posts', ['id' => $duePost->id, 'status' => 'published']);
        $this->assertDatabaseHas('posts', ['id' => $futurePost->id, 'status' => 'scheduled']);
        $this->assertDatabaseHas('posts', ['id' => $draftPost->id, 'status' => 'draft']);
    }
}
