<?php

namespace Tests\Feature\Api\V1\Public;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class PublicContentGuardTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_future_dated_published_post_is_hidden_by_slug(): void
    {
        $author = User::factory()->staff()->create();
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'type_category' => 'berita',
            'published_at' => now()->addDays(2),
            'author_id' => $author->id,
        ]);

        $this->signedGetJson("/api/v1/public/posts/{$post->slug}")
            ->assertNotFound();
    }

    public function test_published_post_with_past_date_is_visible_by_slug(): void
    {
        $author = User::factory()->staff()->create();
        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'type_category' => 'berita',
            'published_at' => now()->subDay(),
            'author_id' => $author->id,
        ]);

        $this->signedGetJson("/api/v1/public/posts/{$post->slug}")
            ->assertOk();
    }

    public function test_future_dated_page_is_hidden_by_slug(): void
    {
        $author = User::factory()->staff()->create();
        $page = Post::factory()->create([
            'post_type' => 'page',
            'status' => 'published',
            'published_at' => now()->addDays(2),
            'author_id' => $author->id,
        ]);

        $this->signedGetJson("/api/v1/public/pages/{$page->slug}")
            ->assertNotFound();
    }

    public function test_visitor_referer_query_string_is_stripped(): void
    {
        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/berita/1',
            'referer' => 'https://www.google.com/search?q=pn+tanah+grogot+rahasia',
        ])->assertStatus(202);

        $this->assertDatabaseHas('visitor_events', [
            'path' => '/berita/1',
            'referer' => 'https://www.google.com/search',
        ]);
        $this->assertDatabaseMissing('visitor_events', [
            'referer' => 'https://www.google.com/search?q=pn+tanah+grogot+rahasia',
        ]);
    }

    public function test_jadwal_sidang_per_page_is_clamped(): void
    {
        $this->signedGetJson('/api/v1/public/jadwal-sidang?per_page=100000')
            ->assertOk()
            ->assertJsonPath('per_page', 50);
    }
}
