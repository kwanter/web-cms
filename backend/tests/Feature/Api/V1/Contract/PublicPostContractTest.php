<?php

namespace Tests\Feature\Api\V1\Contract;

use App\Models\Post;
use App\Models\PostMedia;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\URL;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Pins the public Post wire shape (raw Eloquent serialization — the public
 * controllers return response()->json($model), no API resource).
 *
 * Frontend mirror: frontend/src/lib/cms-types.ts (ApiPost / ApiPostMedia).
 * If this test fails, the API contract changed — update BOTH sides.
 */
class PublicPostContractTest extends TestCase
{
    use RefreshDatabase;

    private User $author;

    private Post $post;

    protected function setUp(): void
    {
        parent::setUp();

        $this->author = User::factory()->create(['name' => 'Penulis Berita']);
        $this->post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => now()->subDay(),
            'author_id' => $this->author->id,
            'type_category' => 'berita',
            'sync_to_gallery' => false,
            'is_featured' => false,
        ]);
        PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/hero.jpg',
            'original_name' => 'hero.jpg',
            'title' => 'Hero',
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'size' => 1024,
            'sync_to_gallery' => false,
            'sort_order' => 0,
        ]);
    }

    public function test_lead_only_and_empty_archives_have_no_phantom_page(): void
    {
        $this->signedGetJson('/api/v1/public/posts?category=berita')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('last_page', 1)
            ->assertJsonPath('from', 1)->assertJsonPath('to', 1)
            ->assertJsonPath('next_page_url', null);
        $this->signedGetJson('/api/v1/public/posts?category=berita&page=2')
            ->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('last_page', 1)
            ->assertJsonPath('from', null)->assertJsonPath('to', null);
        $this->signedGetJson('/api/v1/public/posts?category=pengumuman')
            ->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('total', 0)
            ->assertJsonPath('last_page', 1)->assertJsonPath('next_page_url', null);
    }

    public function test_homepage_announcements_match_the_six_latest_archive_posts(): void
    {
        $posts = Post::factory()->state([
            'post_type' => 'post',
            'type_category' => 'lelang',
            'status' => 'published',
            'published_at' => now()->subHour(),
        ]);
        $primary = $posts->count(6)->create([
            'type_category' => 'pengumuman',
            'published_at' => now()->subDay(),
        ]);
        $primary->last()->syncTaxonomy(['pengumuman'], []);
        $auction = $posts->create();
        $auction->syncTaxonomy(['pengumuman', 'berita'], []);
        $posts->create();
        $posts->create(['status' => 'draft'])->syncTaxonomy(['pengumuman'], []);
        $posts->create(['published_at' => now()->addDay()])->syncTaxonomy(['pengumuman'], []);
        $posts->create(['post_type' => 'page'])->syncTaxonomy(['pengumuman'], []);

        $archive = $this->signedGetJson('/api/v1/public/posts?category=pengumuman')->assertOk()->json('data');
        $topics = $this->signedGetJson('/api/v1/public/homepage')->assertOk()->json('latest_topics');

        $this->assertSame([$auction->id, ...$primary->reverse()->modelKeys()], array_column($archive, 'id'));
        $this->assertSame(array_slice(array_column($archive, 'id'), 0, 6), array_column($topics['pengumuman'], 'id'));
        $this->assertSame([$this->post->id], array_column($topics['berita'], 'id'));
    }

    public function test_public_grids_fill_rows_without_repeating_or_losing_posts(): void
    {
        foreach (['berita', 'pengumuman', 'kegiatan', 'artikel', 'liputan', 'ucapan', 'relaas', 'prestasi'] as $category) {
            $lead = in_array($category, ['relaas', 'prestasi'], true) ? 0 : 1;
            $posts = Post::factory()->count(24 + $lead)->create([
                'post_type' => 'post',
                'type_category' => $category,
                'status' => 'published',
                'published_at' => now()->startOfHour(),
                'author_id' => $this->author->id,
            ]);
            $total = $posts->count() + ($category === 'berita' ? 1 : 0);
            $seen = [];
            foreach ([1, 2] as $page) {
                $count = $page === 1 ? 12 + $lead : 12;
                $response = $this->signedGetJson("/api/v1/public/posts?category={$category}&page={$page}")
                    ->assertOk()
                    ->assertJsonCount($count, 'data')
                    ->assertJsonPath('per_page', $count)
                    ->assertJsonPath('total', $total)
                    ->assertJsonPath('last_page', $category === 'berita' ? 3 : 2)
                    ->assertJsonPath('from', count($seen) + 1)
                    ->assertJsonPath('to', count($seen) + $count);
                array_push($seen, ...array_column($response->json('data'), 'id'));
            }
            $this->assertSame($posts->reverse()->values()->modelKeys(), $seen);
        }

        $this->signedGetJson('/api/v1/public/posts?category=berita&page=3')
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $this->post->id)
            ->assertJsonPath('from', 26)->assertJsonPath('to', 26)
            ->assertJsonPath('next_page_url', null);
        $this->signedGetJson('/api/v1/public/posts')->assertJsonPath('per_page', 9);
    }

    /**
     * Pins the public + preview wire contract for the pdf viewer toggle
     * (spec spec-feature-pdf-viewer-toggle §3.1 REQ-003, §5 AC-006).
     */
    public function test_public_and_preview_payloads_expose_pdf_viewer_enabled(): void
    {
        $post = $this->signedGetJson('/api/v1/public/posts/'.$this->post->slug)
            ->assertOk()
            ->json('post');
        $this->assertIsBool($post['pdf_viewer_enabled']);
        $this->assertTrue($post['pdf_viewer_enabled']);

        $pageModel = Post::factory()->create(['post_type' => 'page', 'status' => 'published']);
        $page = $this->signedGetJson('/api/v1/public/pages/'.$pageModel->slug)
            ->assertOk()
            ->json('page');
        $this->assertTrue($page['pdf_viewer_enabled']);

        // Signed draft preview carries the flag too (AC-006).
        $previewUrl = URL::temporarySignedRoute('api.v1.public.previews.posts', now()->addMinutes(5), ['post' => $this->post]);
        $preview = $this->signedGetJson($previewUrl)
            ->assertOk()
            ->json('post');
        $this->assertTrue($preview['pdf_viewer_enabled']);

        // Page previews share PublicPostResource; pin the flag there too
        // (plan plan-refactor-pdf-viewer-toggle-v1.1 TASK-203, SPEC-03).
        $pagePreviewUrl = URL::temporarySignedRoute('api.v1.public.previews.pages', now()->addMinutes(5), ['post' => $pageModel]);
        $pagePreview = $this->signedGetJson($pagePreviewUrl)
            ->assertOk()
            ->json('page');
        $this->assertIsBool($pagePreview['pdf_viewer_enabled']);
        $this->assertTrue($pagePreview['pdf_viewer_enabled']);
    }

    public function test_internal_columns_do_not_leak_into_public_wire(): void
    {
        $response = $this->signedGetJson('/api/v1/public/posts/'.$this->post->slug);

        $response->assertOk();
        $post = $response->json('post');

        foreach ([
            'media_items',
            'is_temporary',
            'temp_expires_at',
            'featured_image_disk',
            'sync_to_gallery',
            'is_featured',
        ] as $field) {
            $this->assertArrayNotHasKey($field, $post, "public Post leaked internal field: {$field}");
        }
    }

    public function test_public_post_show_wire_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/posts/'.$this->post->slug);

        $response->assertOk();
        $post = $response->json('post');

        $this->assertSame(
            [
                'author', 'author_id', 'categories', 'content', 'created_at', 'deleted_at', 'excerpt',
                'featured_image_path', 'id', 'media', 'pdf_viewer_enabled', 'post_type', 'published_at',
                'seo_description', 'seo_title', 'slug', 'status', 'tags', 'title',
                'type_category', 'updated_at', 'video_url',
            ],
            $this->sortedKeys($post),
        );

        // author: display-only projection (id, name); internal/login fields omitted.
        $this->assertSame(
            ['id', 'name'],
            $this->sortedKeys($post['author']),
        );

        // media: trimmed public PostMedia shape (TICKET-01). Only the fields the
        // public frontend consumes are exposed; internal columns (post_id, disk,
        // is_active, sort_order, sync_to_gallery, metadata, size, original_name,
        // timestamps) are intentionally absent.
        $this->assertCount(1, $post['media']);
        $this->assertSame(
            [
                'alt_text', 'caption', 'embed_url', 'file_path', 'media_type', 'mime_type', 'title',
            ],
            $this->sortedKeys($post['media'][0]),
        );

        // value types consumed by the frontend.
        $this->assertIsInt($post['id']);
        $this->assertIsString($post['title']);
        $this->assertSame('berita', $post['type_category']);
        $this->assertIsString($post['published_at']);
        $this->assertNull($post['deleted_at']);
        $this->assertIsArray($response->json('related'));
    }

    public function test_public_post_index_wire_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/posts');

        $response->assertOk();
        $envelope = $response->json();

        $this->assertSame(
            [
                'author', 'author_id', 'content', 'created_at', 'deleted_at', 'excerpt',
                'featured_image_path', 'id', 'media', 'pdf_viewer_enabled', 'post_type', 'published_at',
                'seo_description', 'seo_title', 'slug', 'status', 'title',
                'type_category', 'updated_at', 'video_url',
            ],
            $this->sortedKeys($envelope['data'][0]),
        );
        $this->assertIsInt($envelope['current_page']);
        $this->assertIsInt($envelope['per_page']);
        $this->assertIsInt($envelope['total']);
        $this->assertSame(1, $envelope['from']);
    }

    /**
     * Runtime (legacy) signature: timestamp.GET./path.sha256(empty body),
     * HMAC-SHA256 with the configured shared secret. Path must include the
     * leading slash — ValidateApiSignature signs '/'.ltrim($request->path(), '/').
     */
    private function signedGetJson(string $uri): TestResponse
    {
        $secret = (string) config('app.api_shared_secret');
        $timestamp = (string) time();
        $path = '/'.ltrim((string) parse_url($uri, PHP_URL_PATH), '/');
        $stringToSign = implode('.', [$timestamp, 'GET', $path, hash('sha256', '')]);
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->withHeaders([
            'X-API-Timestamp' => $timestamp,
            'X-API-Signature' => $signature,
        ])->get($uri);
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
