<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\URL;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class PreviewApiTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_signed_preview_routes_allow_unpublished_posts_and_pages(): void
    {
        $user = User::factory()->create();

        $post = Post::query()->create([
            'title' => 'Draft Berita',
            'slug' => 'draft-berita',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
            'author_id' => $user->id,
        ]);

        $page = Post::query()->create([
            'title' => 'Draft Halaman',
            'slug' => 'draft-halaman',
            'post_type' => 'page',
            'status' => 'draft',
            'author_id' => $user->id,
        ]);

        // Use temporary signed URLs but strip the query string since we're adding our own HMAC signature
        $postUrl = URL::temporarySignedRoute('api.v1.public.previews.posts', now()->addMinutes(5), ['post' => $post]);
        $pageUrl = URL::temporarySignedRoute('api.v1.public.previews.pages', now()->addMinutes(5), ['post' => $page]);

        // Remove query string from URL before passing to signedGetJson (which adds HMAC headers)
        $postUrlPath = parse_url($postUrl, PHP_URL_PATH);
        $pageUrlPath = parse_url($pageUrl, PHP_URL_PATH);

        $this->signedGetJson($postUrlPath ?: $postUrl)
            ->assertOk()
            ->assertJsonPath('post.slug', 'draft-berita');

        $this->signedGetJson($pageUrlPath ?: $pageUrl)
            ->assertOk()
            ->assertJsonPath('page.slug', 'draft-halaman');
    }

    public function test_unsigned_preview_requests_are_forbidden(): void
    {
        $post = Post::query()->create([
            'title' => 'Draft Berita',
            'slug' => 'draft-berita',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);

        $this->signedGetJson("/api/v1/public/previews/posts/{$post->id}")
            ->assertForbidden();
    }
}
