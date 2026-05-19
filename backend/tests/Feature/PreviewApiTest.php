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

        $postUrl = URL::temporarySignedRoute('api.v1.public.previews.posts', now()->addMinutes(5), ['post' => $post]);
        $pageUrl = URL::temporarySignedRoute('api.v1.public.previews.pages', now()->addMinutes(5), ['post' => $page]);

        $this->signedGetJson($postUrl)
            ->assertOk()
            ->assertJsonPath('post.slug', 'draft-berita');

        $this->signedGetJson($pageUrl)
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

        $this->getJson("/api/v1/public/previews/posts/{$post->id}")
            ->assertUnauthorized();
    }

    public function test_hmac_signed_but_laravel_unsigned_preview_requests_are_forbidden(): void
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

    public function test_tampered_preview_signature_is_forbidden(): void
    {
        $post = Post::query()->create([
            'title' => 'Draft Berita',
            'slug' => 'draft-berita',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);

        $url = URL::temporarySignedRoute('api.v1.public.previews.posts', now()->addMinutes(5), ['post' => $post]);
        $tamperedUrl = preg_replace('/signature=[^&]+/', 'signature=invalid', $url);

        $this->signedGetJson($tamperedUrl ?: $url)
            ->assertForbidden();
    }
}
