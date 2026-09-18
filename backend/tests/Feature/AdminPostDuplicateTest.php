<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminPostDuplicateTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        parent::tearDown();
    }

    public function test_admin_duplicates_a_post_as_a_draft_copy_with_taxonomy_and_media_tracking(): void
    {
        $actor = User::factory()->create(['role' => 'admin_it']);
        $author = User::factory()->create(['role' => 'staff_humas']);

        $original = Post::query()->create([
            'title' => 'Laporan Tahunan',
            'slug' => 'laporan-tahunan',
            'author_id' => $author->id,
            'excerpt' => 'Ringkasan laporan.',
            'content' => '<p>Isi laporan lengkap.</p>',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'featured_image_path' => 'media/cover.jpg',
            'featured_image_disk' => 'public',
            'is_featured' => true,
            'seo_title' => 'SEO Laporan',
        ]);
        $original->syncTaxonomy(['Berita'], ['Unggulan']);
        $original->media()->create([
            'media_type' => 'image',
            'file_path' => 'media/inline.jpg',
            'original_name' => 'inline.jpg',
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'size' => 1024,
            'sort_order' => 0,
        ]);

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/admin/posts/{$original->id}/duplicate");

        $response->assertCreated()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.title', 'Laporan Tahunan (Salinan)')
            ->assertJsonPath('data.slug', 'laporan-tahunan-salinan')
            ->assertJsonPath('data.type_category', 'berita')
            ->assertJsonPath('data.author.id', $actor->id);

        $duplicateId = (int) $response->json('data.id');
        $this->assertNotSame($original->id, $duplicateId);

        // The copy mirrors the source field-for-field (excerpt goes through
        // the model's paragraph mutator, so compare against the stored form).
        $duplicate = Post::query()->findOrFail($duplicateId);
        $original->refresh();
        $this->assertSame('draft', $duplicate->status);
        $this->assertSame('Laporan Tahunan (Salinan)', $duplicate->title);
        $this->assertSame('laporan-tahunan-salinan', $duplicate->slug);
        $this->assertSame($original->content, $duplicate->content);
        $this->assertSame($original->excerpt, $duplicate->excerpt);
        $this->assertSame($original->featured_image_path, $duplicate->featured_image_path);
        $this->assertSame('berita', $duplicate->type_category);
        $this->assertFalse($duplicate->is_featured);
        $this->assertSame($actor->id, $duplicate->author_id);
        $this->assertNull($duplicate->published_at);

        // Copy's content media is tracked, or orphan cleanup would delete
        // uploads the original still renders.
        $this->assertDatabaseHas('post_media', [
            'post_id' => $duplicateId,
            'file_path' => 'media/inline.jpg',
        ]);

        // Taxonomy followed the copy.
        $this->assertSame(['Berita'], $duplicate->categories->pluck('name')->all());
        $this->assertSame(['Unggulan'], $duplicate->tags->pluck('name')->all());

        // Original is untouched.
        $this->assertSame('published', $original->status);
        $this->assertSame('Laporan Tahunan', $original->title);
        $this->assertCount(1, $original->media()->get());
    }

    public function test_second_duplicate_gets_an_incremented_slug(): void
    {
        $actor = User::factory()->create(['role' => 'admin_it']);

        $original = Post::query()->create([
            'title' => 'Rapat',
            'slug' => 'rapat',
            'author_id' => $actor->id,
            'content' => '<p>Rapat.</p>',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/admin/posts/{$original->id}/duplicate")
            ->assertCreated();

        $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/admin/posts/{$original->id}/duplicate")
            ->assertCreated()
            ->assertJsonPath('data.slug', 'rapat-salinan-2');
    }

    public function test_page_duplicate_is_a_draft_copy_without_taxonomy(): void
    {
        $actor = User::factory()->create(['role' => 'admin_it']);

        $page = Post::query()->create([
            'title' => 'Profil Layanan',
            'slug' => 'profil-layanan',
            'author_id' => $actor->id,
            'content' => '<p>Layanan.</p>',
            'post_type' => 'page',
            'status' => 'published',
        ]);

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/admin/pages/{$page->id}/duplicate");

        $response->assertCreated()
            ->assertJsonPath('data.slug', 'profil-layanan-salinan')
            ->assertJsonPath('data.type_category', null);

        $this->assertDatabaseHas('posts', [
            'id' => (int) $response->json('data.id'),
            'post_type' => 'page',
            'status' => 'draft',
        ]);
    }

    public function test_duplicate_rejects_a_post_type_mismatch(): void
    {
        $actor = User::factory()->create(['role' => 'admin_it']);

        $page = Post::query()->create([
            'title' => 'Halaman',
            'slug' => 'halaman',
            'author_id' => $actor->id,
            'post_type' => 'page',
            'status' => 'draft',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/admin/posts/{$page->id}/duplicate")
            ->assertNotFound();
    }

    public function test_staff_cannot_duplicate_another_authors_post(): void
    {
        $author = User::factory()->create(['role' => 'staff_humas']);
        $other = User::factory()->create(['role' => 'staff_humas']);

        $post = Post::query()->create([
            'title' => 'Berita Orang Lain',
            'slug' => 'berita-orang-lain',
            'author_id' => $author->id,
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);

        $this->actingAs($other, 'sanctum')
            ->postJson("/api/v1/admin/posts/{$post->id}/duplicate")
            ->assertForbidden();
    }
}
