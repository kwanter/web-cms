<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Public;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class PublicUserProjectionTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_public_posts_and_pages_omit_staff_nip_role_and_login_timestamps(): void
    {
        $author = User::factory()->create([
            'nip' => '199001012020011001',
            'name' => 'Operator Pengadilan',
            'role' => 'admin_it',
            'is_active' => true,
            'last_login_at' => now(),
        ]);

        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => now()->subHour(),
            'author_id' => $author->id,
        ]);

        $page = Post::factory()->create([
            'post_type' => 'page',
            'status' => 'published',
            'published_at' => now()->subHour(),
            'author_id' => $author->id,
        ]);

        foreach ([
            $this->signedGetJson('/api/v1/public/posts')->json('data.0.author'),
            $this->signedGetJson('/api/v1/public/posts/'.$post->slug)->json('post.author'),
            $this->signedGetJson('/api/v1/public/pages/'.$page->slug)->json('page.author'),
        ] as $projected) {
            $keys = array_keys($projected);
            sort($keys);
            $this->assertSame(['id', 'name'], $keys);
            $this->assertArrayNotHasKey('nip', $projected);
            $this->assertArrayNotHasKey('role', $projected);
            $this->assertArrayNotHasKey('is_active', $projected);
            $this->assertArrayNotHasKey('last_login_at', $projected);
        }
    }
}
