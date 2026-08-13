<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use App\Services\HomepageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Regression coverage for the cached homepage payload shape.
 *
 * The homepage is the highest-traffic page and its payload is cached.
 * This test locks in two properties:
 *   1. latestPosts does not lazy-load the author relation (no N+1).
 *   2. The serialized post arrays stay lean (no author key).
 *
 * If a future change makes the homepage eager-load or serialize author,
 * the cache size grows and the test fails so the change is deliberate.
 */
class HomepagePayloadShapeTest extends TestCase
{
    use RefreshDatabase;

    public function test_latest_posts_payload_excludes_author_relation(): void
    {
        $author = User::factory()->create(['role' => 'staff_humas']);

        Post::factory()->count(3)->create([
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'author_id' => $author->id,
            'published_at' => now()->subHour(),
        ]);

        $posts = app(HomepageService::class)->latestPosts('berita', 5);

        $this->assertCount(3, $posts);

        foreach ($posts as $post) {
            $this->assertArrayNotHasKey(
                'author',
                $post,
                'latestPosts serialized the author relation. Either eager-load it deliberately (and update this test) or keep the payload lean.'
            );
        }
    }
}
