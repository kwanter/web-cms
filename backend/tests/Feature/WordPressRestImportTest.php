<?php

namespace Tests\Feature;

use App\Models\ImportMapping;
use App\Models\MediaFile;
use App\Models\Post;
use App\Support\Imports\WordPressRestImporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class WordPressRestImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_rest_import_downloads_media_rewrites_content_maps_category_and_is_idempotent(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([
                ['id' => 72, 'slug' => 'pengumuman-lelang-barang-dan-jasa', 'name' => 'Pengumuman Lelang Barang dan Jasa', 'count' => 1],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 123,
                    'date' => '2026-05-10T09:00:00',
                    'modified' => '2026-05-10T10:00:00',
                    'slug' => 'lelang-kursi-kantor',
                    'status' => 'publish',
                    'link' => 'https://old.test/lelang-kursi-kantor/',
                    'title' => ['rendered' => 'Lelang Kursi Kantor'],
                    'content' => ['rendered' => '<p>Isi</p><figure><img src="https://old.test/wp-content/uploads/2026/05/kursi.jpg" alt="Kursi"></figure>'],
                    'excerpt' => ['rendered' => '<p>Ringkas</p>'],
                    'categories' => [72],
                    'featured_media' => 456,
                    '_embedded' => [
                        'wp:featuredmedia' => [[
                            'id' => 456,
                            'source_url' => 'https://old.test/wp-content/uploads/2026/05/featured.jpg',
                            'alt_text' => 'Foto lelang',
                            'mime_type' => 'image/jpeg',
                            'title' => ['rendered' => 'Featured'],
                        ]],
                    ],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/featured.jpg' => Http::response(UploadedFile::fake()->image('featured.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/kursi.jpg' => Http::response(UploadedFile::fake()->image('kursi.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'lelang-kursi-kantor')->firstOrFail();

        $this->assertSame('lelang', $post->type_category);
        $this->assertSame('published', $post->status);
        $this->assertSame('imports/wordpress/2026/05/featured.jpg', $post->featured_image_path);
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/kursi.jpg', $post->content);
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content);

        Storage::disk('public')->assertExists('imports/wordpress/2026/05/featured.jpg');
        Storage::disk('public')->assertExists('imports/wordpress/2026/05/kursi.jpg');
        $this->assertSame(2, MediaFile::query()->count());

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $this->assertSame(1, Post::query()->count());
        $this->assertSame(2, MediaFile::query()->count());
    }

    public function test_rest_import_dry_run_writes_nothing(): void
    {
        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 321,
                    'date' => '2026-05-10T09:00:00',
                    'slug' => 'dry-run-post',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Dry Run Post'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                    'featured_media' => 0,
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test', '--dry-run' => true])
            ->assertSuccessful();

        $this->assertSame(0, Post::query()->count());
        $this->assertSame(0, ImportMapping::query()->count());
    }

    public function test_rest_import_persists_multiple_categories_and_tags(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([
                ['id' => 10, 'slug' => 'berita', 'name' => 'Berita', 'count' => 1],
                ['id' => 11, 'slug' => 'kegiatan', 'name' => 'Kegiatan', 'count' => 1],
            ], 200, ['X-WP-Total' => '2', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([
                ['id' => 5, 'slug' => 'sidang', 'name' => 'Sidang', 'count' => 1],
                ['id' => 6, 'slug' => 'putusan', 'name' => 'Putusan', 'count' => 1],
            ], 200, ['X-WP-Total' => '2', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 555,
                    'date' => '2026-06-01T08:00:00',
                    'slug' => 'sidang-pidana-umum',
                    'status' => 'publish',
                    'link' => 'https://old.test/sidang-pidana-umum/',
                    'title' => ['rendered' => 'Sidang Pidana Umum'],
                    'content' => ['rendered' => '<p>Isi berita sidang</p>'],
                    'excerpt' => ['rendered' => '<p>Ringkas</p>'],
                    'categories' => [10, 11],
                    'tags' => [5, 6],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'sidang-pidana-umum')->firstOrFail();

        $this->assertSame('berita', $post->type_category, 'primary category should be first match in allowed list');
        $this->assertSame(['berita', 'kegiatan'], $post->categories_json);
        $this->assertSame(['Sidang', 'Putusan'], $post->tags_json);
    }

    public function test_rest_import_deduplicates_categories_and_drops_unknown(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([
                ['id' => 10, 'slug' => 'pengumuman', 'name' => 'Pengumuman', 'count' => 1],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 999,
                    'date' => '2026-06-15T08:00:00',
                    'slug' => 'pengumuman-penting',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Pengumuman Penting'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [10, 9999, 10],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'pengumuman-penting')->firstOrFail();
        $this->assertSame(['pengumuman'], $post->categories_json);
        $this->assertSame('pengumuman', $post->type_category);
    }

    public function test_rest_import_pulls_wp_pages_as_post_type_page(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([
                [
                    'id' => 777,
                    'date' => '2026-04-01T08:00:00',
                    'slug' => 'tentang-pengadilan',
                    'status' => 'publish',
                    'link' => 'https://old.test/tentang-pengadilan/',
                    'title' => ['rendered' => 'Tentang Pengadilan'],
                    'content' => ['rendered' => '<p>Profil pengadilan</p>'],
                    'parent' => 0,
                    'menu_order' => 1,
                    'featured_media' => 0,
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $page = Post::query()->where('slug', 'tentang-pengadilan')->firstOrFail();

        $this->assertSame('page', $page->post_type);
        $this->assertNull($page->type_category);
        $this->assertSame([], $page->categories_json);
        $this->assertSame([], $page->tags_json);
        $this->assertSame('published', $page->status);

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:page')
            ->where('source_id', '777')
            ->firstOrFail();

        $this->assertSame('post', $mapping->entity_type);
        $this->assertSame($page->id, $mapping->entity_id);
        $this->assertSame('page', $mapping->meta_json['wp_type']);
        $this->assertSame(0, $mapping->meta_json['parent']);
        $this->assertSame(1, $mapping->meta_json['menu_order']);
    }

    public function test_rest_import_no_pages_skips_pages_endpoint(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 50,
                    'date' => '2026-04-01T08:00:00',
                    'slug' => 'satu-post',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Satu Post'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 500, []),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test', '--no-pages' => true])
            ->assertSuccessful();

        $this->assertSame(1, Post::query()->where('post_type', 'post')->count());
        $this->assertSame(0, Post::query()->where('post_type', 'page')->count());
    }

    public function test_rest_import_only_type_page_imports_pages_only(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 80,
                    'date' => '2026-04-01T08:00:00',
                    'slug' => 'sebuah-post',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Sebuah Post'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([
                [
                    'id' => 90,
                    'date' => '2026-04-01T08:00:00',
                    'slug' => 'laman-statis',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Laman Statis'],
                    'content' => ['rendered' => '<p>Isi halaman</p>'],
                    'parent' => 0,
                    'menu_order' => 2,
                    'featured_media' => 0,
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test', '--only-type' => 'page'])
            ->assertSuccessful();

        $this->assertSame(0, Post::query()->where('post_type', 'post')->count());
        $this->assertSame(1, Post::query()->where('post_type', 'page')->count());
        $this->assertNotNull(Post::query()->where('slug', 'laman-statis')->first());
    }

    public function test_analyze_returns_pages_count_and_sample_pages(): void
    {
        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([], 200, ['X-WP-Total' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([
                [
                    'id' => 11,
                    'slug' => 'kontak',
                    'title' => ['rendered' => 'Kontak'],
                    'content' => ['rendered' => '<p>Hubungi kami</p>'],
                    'parent' => 0,
                ],
            ], 200, ['X-WP-Total' => '3', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/media*' => Http::response([], 200, ['X-WP-Total' => '0']),
        ]);

        $response = $this->getJson('/api/v1/admin/wordpress-import/analyze', ['base_url' => 'https://old.test'])
            ?? null;

        // Use the controller directly since /analyze requires auth; call importer instead.
        $analysis = app(WordPressRestImporter::class)->analyze('https://old.test');

        $this->assertSame(3, $analysis['total_pages']);
        $this->assertCount(1, $analysis['sample_pages']);
        $this->assertSame('kontak', $analysis['sample_pages'][0]['slug']);
    }

    public function test_rest_import_promotes_first_inline_image_when_no_featured_media(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 314,
                    'date' => '2026-04-12T09:00:00',
                    'slug' => 'tanpa-featured',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Tanpa Featured'],
                    'content' => ['rendered' => '<p>Pendahuluan</p><figure><img src="https://old.test/wp-content/uploads/2026/04/lead.jpg" alt="Lead"></figure><p>Lanjutan isi</p>'],
                    'excerpt' => ['rendered' => '<p>Ringkas</p>'],
                    'categories' => [],
                    'featured_media' => 0,
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/04/lead.jpg' => Http::response(UploadedFile::fake()->image('lead.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'tanpa-featured')->firstOrFail();

        $this->assertSame('imports/wordpress/2026/04/lead.jpg', $post->featured_image_path);
        Storage::disk('public')->assertExists('imports/wordpress/2026/04/lead.jpg');
    }

    public function test_rest_import_excerpt_with_only_image_yields_empty_plain_text(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 271,
                    'date' => '2026-04-12T09:00:00',
                    'slug' => 'image-only-excerpt',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Image Only Excerpt'],
                    'content' => ['rendered' => '<p>Isi berita</p>'],
                    'excerpt' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/04/only.jpg"></p>'],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'image-only-excerpt')->firstOrFail();
        $this->assertSame('', $post->excerpt, 'image-only excerpt strips to empty after cleanExcerpt and the boot purifier keeps empty as empty');
    }

    public function test_rest_import_excerpt_keeps_plain_text(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 272,
                    'date' => '2026-04-12T09:00:00',
                    'slug' => 'text-excerpt',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Text Excerpt'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => '<p>Ringkasan pendek untuk kartu.</p>'],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'text-excerpt')->firstOrFail();
        $this->assertSame('<p>Ringkasan pendek untuk kartu.</p>', $post->excerpt, 'plain text from cleanExcerpt is wrapped in <p> by the default purifier AutoFormat.AutoParagraph');
    }

    public function test_rest_import_preserves_sticky_flag_in_mapping_meta(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 600,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'pengumuman-penting-sticky',
                    'status' => 'publish',
                    'sticky' => true,
                    'title' => ['rendered' => 'Pengumuman Penting Sticky'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', '600')
            ->firstOrFail();

        $this->assertTrue($mapping->meta_json['sticky']);
    }

    public function test_rest_import_sticky_defaults_false_when_absent(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 601,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-normal-tanpa-sticky',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Post Normal'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', '601')
            ->firstOrFail();

        $this->assertFalse($mapping->meta_json['sticky']);
    }
}
