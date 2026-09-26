<?php

namespace Tests\Feature\Api\V1\Contract;

use App\Models\Post;
use App\Models\PostMedia;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Pins the admin Post wire shape (PostResource).
 *
 * Frontend mirror: frontend/src/lib/cms-admin-types.ts (AdminPost /
 * AdminPostMedia). If this test fails, the API contract changed — update
 * BOTH sides.
 */
class AdminPostContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Post $post;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create([
            'role' => 'admin_it',
            'name' => 'Admin IT',
        ]);
        $this->post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => now()->subDay(),
            'author_id' => $this->admin->id,
            'sync_to_gallery' => false,
            'is_featured' => false,
            'seo_title' => 'SEO Title',
            'seo_description' => 'SEO Description',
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

        Post::factory()->create([
            'post_type' => 'post',
            'status' => 'draft',
            'author_id' => $this->admin->id,
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'status' => 'scheduled',
            'author_id' => $this->admin->id,
        ]);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_admin_post_index_resource_wire_shape(): void
    {
        $response = $this->getJson('/api/v1/admin/posts');

        $response->assertOk();
        $item = $response->json('data.0');

        $this->assertSame(
            [
                'author', 'author_id', 'categories', 'content', 'created_at', 'deleted_at', 'excerpt',
                'featured_image_disk', 'featured_image_path', 'id', 'is_featured',
                'pdf_viewer_enabled', 'post_type', 'published_at', 'seo_description', 'seo_title', 'slug',
                'status', 'sync_to_gallery', 'tags', 'title', 'type_category', 'updated_at',
                'video_url',
            ],
            $this->sortedKeys($item),
        );

        // Index loads author only — media must be absent, not null.
        $this->assertSame(['id', 'name'], $this->sortedKeys($item['author']));
        $this->assertArrayNotHasKey('media', $item);

        // value types consumed by the admin SPA.
        $this->assertIsInt($item['id']);
        $this->assertIsBool($item['sync_to_gallery']);
        $this->assertIsBool($item['is_featured']);
        $this->assertIsBool($item['pdf_viewer_enabled']);
        $this->assertIsString($item['published_at']);
        $this->assertNull($item['deleted_at']);

        // meta.counts — server-computed status tallies consumed by the stats strip.
        $this->assertSame(['draft', 'published', 'scheduled'], $this->sortedKeys($response->json('meta.counts')));
        $this->assertSame(1, $response->json('meta.counts.published'));
        $this->assertSame(1, $response->json('meta.counts.draft'));
        $this->assertSame(1, $response->json('meta.counts.scheduled'));
    }

    public function test_admin_post_show_resource_wire_shape_includes_media(): void
    {
        $response = $this->getJson('/api/v1/admin/posts/'.$this->post->id);

        $response->assertOk();
        $item = $response->json('data');

        $this->assertArrayHasKey('media', $item);
        $this->assertSame(
            [
                'alt_text', 'caption', 'created_at', 'disk', 'embed_url', 'file_path', 'id',
                'media_type', 'mime_type', 'original_name', 'size', 'sort_order',
                'sync_to_gallery', 'title', 'updated_at',
            ],
            $this->sortedKeys($item['media'][0]),
        );
    }

    /**
     * Pins the pdf viewer toggle wire contract (spec
     * spec-feature-pdf-viewer-toggle §3.1 REQ-001/002): column default true,
     * explicit boolean persisted, update flips it, non-boolean rejected.
     */
    public function test_admin_post_pdf_viewer_enabled_default_and_persistence(): void
    {
        // Store without the field → column default true (ASSUMPTION-005).
        $created = $this->postJson('/api/v1/admin/posts', [
            'title' => 'Viewer Default',
            'slug' => 'viewer-default',
            'content' => '<p>x</p>',
            'status' => 'draft',
        ]);
        $created->assertCreated();
        $this->assertTrue($created->json('data.pdf_viewer_enabled'));

        // Store with explicit false → persisted and returned.
        $off = $this->postJson('/api/v1/admin/posts', [
            'title' => 'Viewer Off',
            'slug' => 'viewer-off',
            'content' => '<p>x</p>',
            'status' => 'draft',
            'pdf_viewer_enabled' => false,
        ]);
        $off->assertCreated();
        $this->assertFalse($off->json('data.pdf_viewer_enabled'));
        $postId = (int) $off->json('data.id');

        // Update flips it back on.
        $updated = $this->putJson("/api/v1/admin/posts/{$postId}", ['pdf_viewer_enabled' => true]);
        $updated->assertOk();
        $this->assertTrue($updated->json('data.pdf_viewer_enabled'));

        // Non-boolean input is rejected.
        $this->postJson('/api/v1/admin/posts', [
            'title' => 'Viewer Bad',
            'slug' => 'viewer-bad',
            'content' => '<p>x</p>',
            'status' => 'draft',
            'pdf_viewer_enabled' => 'maybe',
        ])->assertJsonValidationErrors('pdf_viewer_enabled');
    }

    public function test_admin_can_store_and_update_post_taxonomy(): void
    {
        // Store with categories + tags
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/posts', [
            'title' => 'Taxonomy Post',
            'slug' => 'taxonomy-post',
            'status' => 'draft',
            'categories' => ['Berita', 'Kegiatan'],
            'tags' => ['Sidang', 'Putusan'],
        ]);

        $response->assertCreated();
        $post = Post::query()->where('slug', 'taxonomy-post')->firstOrFail();
        $this->assertSame(['Berita', 'Kegiatan'], $post->categories()->pluck('name')->all());
        $this->assertSame(['Putusan', 'Sidang'], $post->tags()->pluck('name')->all());

        // Update — replace categories, clear tags
        $this->actingAs($this->admin, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$post->id}", [
                'categories' => ['Pengumuman'],
                'tags' => [],
            ])
            ->assertOk();

        $this->assertSame(['Pengumuman'], $post->fresh()->categories()->pluck('name')->all());
        $this->assertSame([], $post->fresh()->tags()->pluck('name')->all());
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
