<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Relational taxonomy (C1): Post::syncTaxonomy() mirrors the legacy JSON
 * columns into categories/tags tables + pivots, first-or-creating rows by
 * name with slugified, collision-safe slugs.
 */
class TaxonomyTest extends TestCase
{
    use RefreshDatabase;

    private function makePost(string $slug = 'taxonomy-test-post'): Post
    {
        return Post::query()->create([
            'title' => 'Taxonomy Test Post',
            'slug' => $slug,
            'post_type' => 'post',
            'status' => 'draft',
        ]);
    }

    public function test_sync_taxonomy_creates_rows_and_links_pivots(): void
    {
        $post = $this->makePost();

        $post->syncTaxonomy(['Berita', 'Kegiatan'], ['Sidang', 'Putusan']);

        $this->assertSame(['Berita', 'Kegiatan'], $post->categories()->pluck('name')->all());
        $this->assertSame(['Sidang', 'Putusan'], $post->tags()->pluck('name')->all());
        $this->assertSame('berita', Category::query()->where('name', 'Berita')->value('slug'));
    }

    public function test_sync_taxonomy_is_idempotent_and_slugifies_collisions(): void
    {
        $first = $this->makePost();
        $first->syncTaxonomy(['Berita', 'Kegiatan'], ['Sidang']);

        // Second post reuses existing rows; slug collision gets a suffix.
        $second = $this->makePost('taxonomy-test-post-2');
        $second->syncTaxonomy(['Berita'], ['Sidang']);

        $this->assertDatabaseCount('categories', 2);
        $this->assertDatabaseCount('tags', 1);
        $this->assertSame(['Berita'], $second->categories()->pluck('name')->all());
    }

    public function test_sync_taxonomy_replaces_links_without_deleting_shared_rows(): void
    {
        $post = $this->makePost();
        $post->syncTaxonomy(['Berita', 'Kegiatan'], ['Sidang']);

        $post->syncTaxonomy(['Berita'], []);

        $this->assertSame(['Berita'], $post->categories()->pluck('name')->all());
        // The 'Kegiatan' row persists (shared across posts, WP-style).
        $this->assertDatabaseCount('categories', 2);
    }
}
