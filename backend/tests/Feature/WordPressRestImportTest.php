<?php

namespace Tests\Feature;

use App\Enums\ImportRunStatus;
use App\Jobs\ImportWordPressMedia;
use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\MediaFile;
use App\Models\Post;
use App\Support\Imports\WordPressRestImporter;
use Illuminate\Filesystem\FilesystemAdapter;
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
        $this->assertSame(['berita', 'kegiatan'], $post->categories()->pluck('name')->all());
        $this->assertSame(['Putusan', 'Sidang'], $post->tags()->pluck('name')->all());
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
        $this->assertSame(['pengumuman'], $post->categories()->pluck('name')->all());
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
        $this->assertSame([], $page->categories()->pluck('name')->all());
        $this->assertSame([], $page->tags()->pluck('name')->all());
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

    public function test_rest_import_skips_external_and_non_image_media(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 700,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-mixed-media',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Post Mixed Media'],
                    'content' => ['rendered' => '<p><img src="https://example.com/external.jpg"></p><p><img src="https://old.test/wp-content/uploads/2026/05/doc.pdf"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            // A PDF header alone is not enough; the body must carry the PDF
            // magic prefix or an advertised application/pdf is skipped.
            'old.test/wp-content/uploads/2026/05/doc.pdf' => Http::response('not actually a PDF', 200, ['Content-Type' => 'application/pdf']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        // External image and non-image upload URLs are left unchanged; no media downloaded.
        $post = Post::query()->where('slug', 'post-mixed-media')->firstOrFail();
        $this->assertStringContainsString('https://example.com/external.jpg', $post->content);
        $this->assertStringContainsString('https://old.test/wp-content/uploads/2026/05/doc.pdf', $post->content);
        $this->assertSame(0, MediaFile::query()->count());

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $this->assertGreaterThan(0, ($run->meta_json['media_skipped'] ?? 0) + ($run->meta_json['media_failed'] ?? 0));
        $this->assertContains('external_skipped', collect($run->meta_json['media_warnings'] ?? [])->pluck('type')->all());
        $this->assertContains('non_image_skipped', collect($run->meta_json['media_warnings'] ?? [])->pluck('type')->all());
    }

    public function test_structured_media_refs_preserve_srcset_descriptors_and_normalized_urls(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-content/uploads/2026/05/main.jpg' => Http::response(UploadedFile::fake()->image('main.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/main-300x200.jpg' => Http::response(UploadedFile::fake()->image('main-300x200.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/main-1024x683.jpg' => Http::response(UploadedFile::fake()->image('main-1024x683.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $importer = new class extends WordPressRestImporter
        {
            public function localizeForTest(string $html, string $baseUrl, ImportRun $run): array
            {
                $this->sourceHost = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));

                return $this->localizeContentMediaStructured($html, $baseUrl, $run);
            }
        };

        $result = $importer->localizeForTest(
            '<p><img src="http://old.test/wp-content/uploads/2026/05/main-300x200.jpg" srcset="http://old.test/wp-content/uploads/2026/05/main-300x200.jpg 300w, http://old.test/wp-content/uploads/2026/05/main-1024x683.jpg 1024w" alt="Main"></p>',
            'https://old.test',
            $run,
        );

        $refsByOriginalUrl = collect($result['refs'])->keyBy('original_url');
        $firstRef = $refsByOriginalUrl->get('http://old.test/wp-content/uploads/2026/05/main-300x200.jpg');
        $secondRef = $refsByOriginalUrl->get('http://old.test/wp-content/uploads/2026/05/main-1024x683.jpg');

        $this->assertNotNull($firstRef, 'img[src] and matching srcset candidate must keep a ref for its original URL');
        $this->assertNotNull($secondRef, 'each srcset candidate must keep a ref for its original URL');
        $this->assertSame('https://old.test/wp-content/uploads/2026/05/main-300x200.jpg', $firstRef['normalized_url']);
        $this->assertSame('https://old.test/wp-content/uploads/2026/05/main-1024x683.jpg', $secondRef['normalized_url']);
        $this->assertSame(['300w'], $firstRef['srcset_descriptors']);
        $this->assertSame([300], $firstRef['srcset_widths']);
        $this->assertSame(['1024w'], $secondRef['srcset_descriptors']);
        $this->assertSame([1024], $secondRef['srcset_widths']);
    }

    public function test_rest_import_per_image_download_failure_saves_post_as_partial(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 701,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-broken-image',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Post Broken Image'],
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/missing.jpg"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/missing.jpg' => Http::response('', 404),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        // Post is saved even though media failed.
        $post = Post::query()->where('slug', 'post-broken-image')->firstOrFail();
        $this->assertNotNull($post);
        // Source URL remains because localization failed.
        $this->assertStringContainsString('https://old.test/wp-content/uploads/2026/05/missing.jpg', $post->content);

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $this->assertSame(ImportRunStatus::Partial, $run->status);
        $this->assertGreaterThan(0, $run->meta_json['media_failed'] ?? 0);
        $this->assertNotEmpty($run->meta_json['missed_in_scope_urls'] ?? []);
    }

    public function test_rest_import_persistence_failure_yields_persistence_failed_ref_not_post_failure(): void
    {
        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 702,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-persistence-fail',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Post Persistence Fail'],
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/photo.jpg"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/photo.jpg' => Http::response(UploadedFile::fake()->image('photo.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        // Force Storage::disk('public')->put() to fail to simulate disk-full / permission error.
        // We mock the disk facade so any put() returns false; other disk calls fall through.
        $disk = \Mockery::mock(FilesystemAdapter::class)->makePartial();
        $disk->shouldReceive('put')->andReturn(false);
        Storage::shouldReceive('disk')->with('public')->andReturn($disk);
        Storage::shouldReceive('url')->andReturnUsing(fn ($path) => '/storage/'.$path);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        // Post is saved even when media persistence fails.
        $post = Post::query()->where('slug', 'post-persistence-fail')->firstOrFail();
        $this->assertNotNull($post, 'post must still save when media persistence fails');
        // No MediaFile row written.
        $this->assertSame(0, MediaFile::query()->count());

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $this->assertSame(ImportRunStatus::Partial, $run->status);
        $this->assertGreaterThan(0, $run->meta_json['media_failed'] ?? 0);
    }

    public function test_media_url_mapping_persistence_failure_yields_persistence_failed_ref(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-content/uploads/2026/05/mapped.jpg' => Http::response(UploadedFile::fake()->image('mapped.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $importer = new class extends WordPressRestImporter
        {
            public function localizeForTest(string $html, string $baseUrl, ImportRun $run): array
            {
                $this->sourceHost = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));

                return $this->localizeContentMediaStructured($html, $baseUrl, $run);
            }

            protected function persistMediaMapping(ImportRun $run, string $canonicalUrl, string $originalUrl, string $effectiveUrl, int $mediaId, ?int $size, ?ImportMapping $legacyMapping = null): void
            {
                throw new \RuntimeException('mapping write failed');
            }
        };

        $result = $importer->localizeForTest(
            '<p><img src="https://old.test/wp-content/uploads/2026/05/mapped.jpg"></p>',
            'https://old.test',
            $run,
        );

        $this->assertSame(0, $result['media_success']);
        $this->assertSame(1, $result['media_failed']);
        $this->assertSame('persistence_failed', $result['refs'][0]['disposition']);
        $this->assertSame('persistence_failed', $result['warnings'][0]['type']);
        $this->assertSame(['https://old.test/wp-content/uploads/2026/05/mapped.jpg'], $result['missed_in_scope_urls']);
        $this->assertSame(0, MediaFile::query()->count(), 'mapping persistence failure must not leave a reusable MediaFile row without a mapping');
        $this->assertSame(0, MediaFile::withTrashed()->count(), 'mapping persistence failure must hard-delete the just-created MediaFile row');
        Storage::disk('public')->assertMissing('imports/wordpress/2026/05/mapped.jpg');
    }

    public function test_rest_import_legacy_exact_url_mapping_reused_without_duplicate_media_file(): void
    {
        Storage::fake('public');

        // Seed a legacy RESPONSIVE exact-URL mapping as the previous importer
        // (keyed sha1(exact_url)) would have. The post references the SAME
        // responsive URL, so the importer must: probe the unsized canonical,
        // miss on canonical mapping, fall back to legacy exact lookup, REUSE
        // the legacy MediaFile, forward-fill the canonical mapping, and NOT
        // re-download. This is the real migration path the test must exercise.
        $legacyResponsiveUrl = 'https://old.test/wp-content/uploads/2026/05/legacy-300x200.jpg';
        $canonicalUrl = 'https://old.test/wp-content/uploads/2026/05/legacy.jpg';

        $legacyMedia = MediaFile::query()->create([
            'filename' => 'legacy-300x200.jpg',
            'original_name' => 'legacy-300x200.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 100,
            'disk' => 'public',
            'path' => 'imports/wordpress/2026/05/legacy-300x200.jpg',
            'alt_text' => '',
            'description' => '',
        ]);
        $legacyRun = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'success',
            'started_at' => now(),
            'finished_at' => now(),
        ]);
        ImportMapping::query()->create([
            'import_run_id' => $legacyRun->id,
            'source_type' => 'wordpress-rest:media-url',
            'source_id' => sha1($legacyResponsiveUrl), // legacy exact-URL key
            'entity_type' => 'media_file',
            'entity_id' => $legacyMedia->id,
            'checksum' => sha1($legacyResponsiveUrl),
            'meta_json' => ['url' => $legacyResponsiveUrl],
        ]);

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 703,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-legacy-mapping',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Post Legacy Mapping'],
                    'content' => ['rendered' => '<p><img src="'.$legacyResponsiveUrl.'"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            // If the importer regresses and tries to re-download either URL,
            // these fakes serve an image but the duplicate-row assertions below
            // will catch it.
            'old.test/wp-content/uploads/2026/05/legacy.jpg' => Http::response(UploadedFile::fake()->image('legacy.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/legacy-300x200.jpg' => Http::response(UploadedFile::fake()->image('legacy-300x200.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-legacy-mapping')->firstOrFail();

        // (a) Canonical mapping sha1(canonical_url) now exists pointing at the SAME entity_id.
        $canonicalMapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1($canonicalUrl))
            ->where('entity_type', 'media_file')
            ->firstOrFail();
        $this->assertSame($legacyMedia->id, $canonicalMapping->entity_id, 'canonical mapping must forward-fill to the legacy MediaFile');

        // (b) Legacy exact responsive-URL mapping preserved (not purged).
        $this->assertSame(1, ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1($legacyResponsiveUrl))
            ->where('entity_type', 'media_file')
            ->count(), 'legacy exact-URL mapping must be retained for traceability');

        // (c) No duplicate MediaFile row was created — still exactly one.
        $this->assertSame(1, MediaFile::query()->count(), 'importer must not re-download an already-mapped legacy media file');

        // (d) Post HTML points at the existing legacy media's Storage path.
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/legacy-300x200.jpg', $post->content);
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content);
    }

    public function test_rest_import_canonical_vs_legacy_mapping_conflict_records_warning(): void
    {
        Storage::fake('public');

        // Use a sized URL so canonicalization produces a DIFFERENT source_id
        // than the legacy exact-URL mapping.
        $responsiveUrl = 'https://old.test/wp-content/uploads/2026/05/conflict-300x200.jpg';
        $canonicalUrl = 'https://old.test/wp-content/uploads/2026/05/conflict.jpg';

        // Legacy exact-URL mapping (old importer keyed sha1(responsiveUrl)) → media A.
        $mediaA = MediaFile::query()->create([
            'filename' => 'conflict-a.jpg',
            'original_name' => 'conflict-a.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 100,
            'disk' => 'public',
            'path' => 'imports/wordpress/2026/05/conflict-a.jpg',
            'alt_text' => '',
            'description' => '',
        ]);
        // Canonical mapping (new importer keys sha1(canonicalUrl)) → media B.
        $mediaB = MediaFile::query()->create([
            'filename' => 'conflict-b.jpg',
            'original_name' => 'conflict-b.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 100,
            'disk' => 'public',
            'path' => 'imports/wordpress/2026/05/conflict-b.jpg',
            'alt_text' => '',
            'description' => '',
        ]);
        $legacyRun = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'success',
            'started_at' => now(),
            'finished_at' => now(),
        ]);
        ImportMapping::query()->create([
            'import_run_id' => $legacyRun->id,
            'source_type' => 'wordpress-rest:media-url',
            'source_id' => sha1($responsiveUrl),
            'entity_type' => 'media_file',
            'entity_id' => $mediaA->id,
            'checksum' => sha1($responsiveUrl),
            'meta_json' => ['url' => $responsiveUrl],
        ]);
        ImportMapping::query()->create([
            'import_run_id' => $legacyRun->id,
            'source_type' => 'wordpress-rest:media-url',
            'source_id' => sha1($canonicalUrl),
            'entity_type' => 'media_file',
            'entity_id' => $mediaB->id,
            'checksum' => sha1($canonicalUrl),
            'meta_json' => ['canonical_url' => $canonicalUrl],
        ]);

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 704,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-conflict-mapping',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Post Conflict Mapping'],
                    'content' => ['rendered' => '<p><img src="'.$responsiveUrl.'"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        // Post is saved — not failed.
        $this->assertNotNull(Post::query()->where('slug', 'post-conflict-mapping')->first());

        // A canonical_legacy_conflict warning was recorded somewhere in run meta,
        // because canonical (mediaB) and legacy (mediaA) disagree on entity_id.
        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $allWarnings = json_encode($run->meta_json ?? []);
        $this->assertStringContainsString('canonical_legacy_conflict', $allWarnings);
    }

    public function test_rest_import_canonicalizes_numeric_and_scaled_suffixes_but_not_edit_track(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 705,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-responsive-images',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Responsive Images'],
                    // Numeric -WIDTHxHEIGHT, -scaled, and an edit-track -e<digits> suffix.
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/photo-819x1024.jpg"></p><p><img src="https://old.test/wp-content/uploads/2026/05/poster-scaled.jpg"></p><p><img src="https://old.test/wp-content/uploads/2026/05/edit-e1700000000000.jpg"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            // Canonical unsized URLs return image MIME.
            'old.test/wp-content/uploads/2026/05/photo.jpg' => Http::response(UploadedFile::fake()->image('photo.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/poster.jpg' => Http::response(UploadedFile::fake()->image('poster.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            // Edit-track suffix should NOT be canonicalized — the importer probes the exact URL.
            'old.test/wp-content/uploads/2026/05/edit-e1700000000000.jpg' => Http::response(UploadedFile::fake()->image('edit.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        // Three distinct media files (canonical for the two sized ones, exact for edit-track).
        $this->assertSame(3, MediaFile::query()->count());

        // Canonical mappings key on the unsized URL.
        $this->assertTrue(ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1('https://old.test/wp-content/uploads/2026/05/photo.jpg'))
            ->where('entity_type', 'media_file')
            ->exists());
        $this->assertTrue(ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1('https://old.test/wp-content/uploads/2026/05/poster.jpg'))
            ->where('entity_type', 'media_file')
            ->exists());
        // Edit-track kept its suffix in the canonical identity.
        $this->assertTrue(ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1('https://old.test/wp-content/uploads/2026/05/edit-e1700000000000.jpg'))
            ->where('entity_type', 'media_file')
            ->exists());
    }

    public function test_rest_import_canonical_probe_failure_falls_back_to_responsive_url(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 706,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-probe-fail',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Probe Fail'],
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/fallback-300x200.jpg"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            // Canonical unsized probe returns 404.
            'old.test/wp-content/uploads/2026/05/fallback.jpg' => Http::response('', 404),
            // Exact responsive URL serves a valid image.
            'old.test/wp-content/uploads/2026/05/fallback-300x200.jpg' => Http::response(UploadedFile::fake()->image('fallback.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-probe-fail')->firstOrFail();
        // Image was localized (responsive variant) — no source URL leaks.
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content);
        $this->assertSame(1, MediaFile::query()->count());

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $allMeta = json_encode($run->meta_json ?? []);
        $this->assertStringContainsString('canonical_probe_failed', $allMeta, 'fallback must be surfaced as canonical_probe_failed warning');
    }

    public function test_rest_import_strips_srcset_in_ticket_1a(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 707,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-srcset-strip',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Srcset Strip'],
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/main-300x200.jpg" srcset="https://old.test/wp-content/uploads/2026/05/main-300x200.jpg 300w, https://old.test/wp-content/uploads/2026/05/main-1024x683.jpg 1024w" alt="Main"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/main.jpg' => Http::response(UploadedFile::fake()->image('main.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/main-300x200.jpg' => Http::response(UploadedFile::fake()->image('main.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/main-1024x683.jpg' => Http::response(UploadedFile::fake()->image('main.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-srcset-strip')->firstOrFail();
        $this->assertStringNotContainsString('srcset', $post->content, 'srcset must be stripped entirely in ticket 1a');
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content);
    }

    public function test_rest_import_rewrites_multiple_distinct_exact_upload_urls(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 708,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-two-exact-images',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Two Exact Images'],
                    // Two distinct exact (non-canonicalizable) upload URLs in one post.
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/alpha.jpg"></p><p><img src="https://old.test/wp-content/uploads/2026/05/beta.jpg"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/alpha.jpg' => Http::response(UploadedFile::fake()->image('alpha.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/beta.jpg' => Http::response(UploadedFile::fake()->image('beta.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-two-exact-images')->firstOrFail();

        // BOTH images rewritten to local Storage URLs.
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/alpha.jpg', $post->content, 'first exact image must be rewritten');
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/beta.jpg', $post->content, 'second exact image must be rewritten (memo-key must not collapse)');
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content);

        $this->assertSame(2, MediaFile::query()->count());

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $this->assertSame(ImportRunStatus::Success, $run->status, 'run must be success when both images localize');
        $this->assertEmpty($run->meta_json['missed_in_scope_urls'] ?? [], 'no source-site URLs should remain');
    }

    public function test_rest_import_rewrites_urls_with_query_and_fragment(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 709,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-query-fragment',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Query Fragment'],
                    // WordPress cache-buster query + fragment anchor.
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/cachebust.jpg?ver=12345"></p><p><img src="https://old.test/wp-content/uploads/2026/05/anchor.jpg#section"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/cachebust.jpg' => Http::response(UploadedFile::fake()->image('cachebust.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/anchor.jpg' => Http::response(UploadedFile::fake()->image('anchor.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-query-fragment')->firstOrFail();

        // Both query-bearing and fragment-bearing URLs rewrite to local Storage URLs.
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/cachebust.jpg', $post->content, 'query-bearing src must be rewritten');
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/anchor.jpg', $post->content, 'fragment-bearing src must be rewritten');
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content);

        $this->assertSame(2, MediaFile::query()->count());

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $this->assertEmpty($run->meta_json['missed_in_scope_urls'] ?? [], 'no source-site URLs should remain');
    }

    public function test_rest_import_unknown_registered_size_suffix_not_unsized(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 710,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-unknown-size-suffix',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Unknown Size Suffix'],
                    // Unknown registered/custom size suffix must NOT be canonicalized.
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/photo-large.jpg"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/photo-large.jpg' => Http::response(UploadedFile::fake()->image('photo-large.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            // If the importer regresses and tries to probe an unsized canonical,
            // this fake serves a 404 so the test catches the unwanted probe.
            'old.test/wp-content/uploads/2026/05/photo.jpg' => Http::response('', 404),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-unknown-size-suffix')->firstOrFail();
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/photo-large.jpg', $post->content);
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content);

        // Mapping is keyed on the EXACT photo-large.jpg URL — no canonical entry for photo.jpg.
        $this->assertTrue(ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1('https://old.test/wp-content/uploads/2026/05/photo-large.jpg'))
            ->where('entity_type', 'media_file')
            ->exists(), 'exact identity must be preserved for unknown-size suffix');
        $this->assertFalse(ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1('https://old.test/wp-content/uploads/2026/05/photo.jpg'))
            ->where('entity_type', 'media_file')
            ->exists(), 'unknown-size suffix must NOT be unsized to a canonical URL');
    }

    public function test_rest_import_srcset_collapses_when_multiple_candidates_map_to_one_stored_file(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 711,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-srcset-collapse',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Srcset Collapse'],
                    // Both responsive variants canonicalize to gallery.jpg → one stored file.
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/gallery-300x200.jpg" srcset="https://old.test/wp-content/uploads/2026/05/gallery-300x200.jpg 300w, https://old.test/wp-content/uploads/2026/05/gallery-1024x683.jpg 1024w" alt="Gallery"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/gallery.jpg' => Http::response(UploadedFile::fake()->image('gallery.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/gallery-300x200.jpg' => Http::response(UploadedFile::fake()->image('gallery-300x200.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/gallery-1024x683.jpg' => Http::response(UploadedFile::fake()->image('gallery-1024x683.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-srcset-collapse')->firstOrFail();

        // Collapse rule: srcset attribute is removed; only localized img[src] remains.
        $this->assertStringNotContainsString('srcset=', $post->content, 'srcset must be removed when variants collapse to one stored file');
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content, 'no source-site URL may remain');
        $this->assertStringContainsString('/storage/imports/wordpress/2026/05/gallery.jpg', $post->content, 'img[src] must point to localized canonical file');
        // Exactly one media record — variants collapsed, not duplicated.
        $this->assertSame(1, MediaFile::query()->count(), 'collapsed variants must produce one media record');
        // No duplicate local URLs with different w descriptors leaked into final HTML.
        $this->assertSame(
            1,
            substr_count($post->content, '/storage/imports/wordpress/2026/05/gallery.jpg'),
            'collapsed srcset must not emit duplicate local URLs'
        );
    }

    public function test_rest_import_srcset_preserved_for_distinct_local_candidates_with_trusted_dimensions(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 712,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-srcset-preserve',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Srcset Preserve'],
                    // Unknown custom suffix "thumb300" and "thumb1024" are NOT
                    // canonicalized by canonicalizeUrl, so each candidate stays
                    // a distinct stored file carrying its own -WIDTHxHEIGHT.
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/banner-thumb300-300x200.jpg" srcset="https://old.test/wp-content/uploads/2026/05/banner-thumb300-300x200.jpg 300w, https://old.test/wp-content/uploads/2026/05/banner-thumb1024-1024x683.jpg 1024w" alt="Banner"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            // 404 on any unsized canonical probe — these custom-suffix URLs are
            // treated as exact identity (canonicalizeUrl returns null for them
            // because the -WIDTHxHEIGHT suffix IS recognized, producing banner-thumb300.jpg
            // and banner-thumb1024.jpg as distinct canonicals — both probes 404,
            // forcing exact-URL fetch which serves distinct files below).
            'old.test/wp-content/uploads/2026/05/banner-thumb300.jpg' => Http::response('', 404),
            'old.test/wp-content/uploads/2026/05/banner-thumb1024.jpg' => Http::response('', 404),
            'old.test/wp-content/uploads/2026/05/banner-thumb300-300x200.jpg' => Http::response(UploadedFile::fake()->image('banner-thumb300-300x200.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/banner-thumb1024-1024x683.jpg' => Http::response(UploadedFile::fake()->image('banner-thumb1024-1024x683.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-srcset-preserve')->firstOrFail();

        // Preservation case: srcset remains, both entries localized with matching w descriptors.
        $this->assertStringContainsString('srcset=', $post->content, 'srcset must be preserved for distinct local candidates with trusted widths');
        $this->assertStringContainsString('-300x200.jpg 300w', $post->content, '300w entry preserved with matching width');
        $this->assertStringContainsString('-1024x683.jpg 1024w', $post->content, '1024w entry preserved with matching width');
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content, 'no source-site URL may remain');
        // Two distinct media records — no collapse.
        $this->assertSame(2, MediaFile::query()->count(), 'distinct local candidates must produce two media records');
    }

    public function test_rest_import_srcset_strips_skipped_and_failed_entries_without_retaining_source_urls(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 713,
                    'date' => '2026-05-01T08:00:00',
                    'slug' => 'post-srcset-partial-failure',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Srcset Partial Failure'],
                    // ok-300x200.jpg canonicalizes to ok.jpg (localized).
                    // 404-image-300x200.jpg canonicalizes to 404-image.jpg (probe fails, fallback also 404 → failed).
                    // external-image-300x200.jpg is on a different host (skipped as external).
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/05/ok-300x200.jpg" srcset="https://old.test/wp-content/uploads/2026/05/ok-300x200.jpg 300w, https://old.test/wp-content/uploads/2026/05/404-image-300x200.jpg 600w, https://example.com/external-image-300x200.jpg 900w" alt="Mixed"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/05/ok.jpg' => Http::response(UploadedFile::fake()->image('ok.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/ok-300x200.jpg' => Http::response(UploadedFile::fake()->image('ok-300x200.jpg')->getContent(), 200, ['Content-Type' => 'image/jpeg']),
            'old.test/wp-content/uploads/2026/05/404-image.jpg' => Http::response('', 404),
            'old.test/wp-content/uploads/2026/05/404-image-300x200.jpg' => Http::response('', 404),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'post-srcset-partial-failure')->firstOrFail();

        // The single localized candidate (ok-300x200.jpg → ok.jpg, unsized) collapses: srcset removed.
        // What matters here: no source-site URL survives, no failed/skipped entry retained.
        $this->assertStringNotContainsString('https://old.test/wp-content/uploads', $post->content, 'no source-site URL may remain');
        $this->assertStringNotContainsString('https://example.com/external-image', $post->content, 'external skipped URL must not be retained in srcset');
        $this->assertStringNotContainsString('404-image', $post->content, 'failed candidate URL must not be retained in srcset');
        // Only ok.jpg was localized.
        $this->assertSame(1, MediaFile::query()->count(), 'only the one resolvable candidate is stored');
    }

    public function test_post_idempotency_preserves_manually_edited_slug_and_updates_same_post_id(): void
    {
        Storage::fake('public');

        // Closure-based fake so a second source-content value can be returned
        // without re-registering Http::fake (which appends rather than
        // replaces for callback-style stubs).
        $callCount = 0;
        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => function () use (&$callCount) {
                $callCount++;
                $content = $callCount === 1 ? '<p>Konten awal</p>' : '<p>Konten diperbarui</p>';

                return Http::response([
                    [
                        'id' => 801,
                        'date' => '2026-06-01T08:00:00',
                        'slug' => 'pengumuman-asli',
                        'status' => 'publish',
                        'title' => ['rendered' => 'Pengumuman Asli'],
                        'content' => ['rendered' => $content],
                        'excerpt' => ['rendered' => ''],
                        'categories' => [],
                    ],
                ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']);
            },
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', '801')
            ->firstOrFail();
        $originalPostId = $mapping->entity_id;
        $post = Post::query()->findOrFail($originalPostId);

        // Editor changes the slug in the CMS without re-running import.
        $post->slug = 'pengumuman-diedit-manual';
        $post->save();

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        // Same CMS post id is updated, no duplicate created.
        $this->assertSame(1, Post::query()->count(), 'no duplicate post on rerun');
        $reloaded = Post::query()->findOrFail($originalPostId);
        $this->assertSame($originalPostId, $reloaded->id, 'same entity id must be updated');
        $this->assertSame('pengumuman-diedit-manual', $reloaded->slug, 'manually edited CMS slug must be preserved');
        $this->assertStringContainsString('Konten diperbarui', (string) $reloaded->content, 'content reflects new source content');
        $this->assertNotNull($reloaded->media_items, 'media_items column should persist (empty array when no media)');
    }

    public function test_post_mapping_meta_preserves_prior_custom_keys_on_update(): void
    {
        Storage::fake('public');

        $callCount = 0;
        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => function () use (&$callCount) {
                $callCount++;
                $content = $callCount === 1 ? '<p>Meta lama</p>' : '<p>Meta baru</p>';

                return Http::response([
                    [
                        'id' => 806,
                        'date' => '2026-06-01T08:00:00',
                        'slug' => 'pengumuman-meta',
                        'status' => 'publish',
                        'title' => ['rendered' => 'Pengumuman Meta'],
                        'content' => ['rendered' => $content],
                        'excerpt' => ['rendered' => ''],
                        'categories' => [],
                    ],
                ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']);
            },
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', '806')
            ->firstOrFail();
        $mapping->update([
            'meta_json' => array_merge($mapping->meta_json, [
                'manual_review_note' => 'preserve this',
                'custom_nested' => ['kept' => true],
            ]),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $mapping->refresh();
        $post = Post::query()->findOrFail($mapping->entity_id);

        $this->assertStringContainsString('Meta baru', (string) $post->content);
        $this->assertSame('preserve this', $mapping->meta_json['manual_review_note'] ?? null);
        $this->assertSame(['kept' => true], $mapping->meta_json['custom_nested'] ?? null);
        $this->assertTrue((bool) data_get($mapping->meta_json, 'media_complete'));
    }

    public function test_post_media_partial_retry_runs_again_on_unchanged_checksum(): void
    {
        Storage::fake('public');

        // Closure-based fake: first pass returns 404 for the image; second
        // pass returns the same 404 stub plus a successful image response.
        // We cannot re-call Http::fake to swap responses cleanly because
        // Laravel appends callback stubs, so closures drive both behaviours.
        // The first pass also returns 404 for the canonical probe (if any)
        // by failing on every call during the first pass.
        $runIndex = 0;
        $imageCalls = 0;
        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 802,
                    'date' => '2026-06-01T08:00:00',
                    'slug' => 'pengumuman-media-partial',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Pengumuman Media Partial'],
                    'content' => ['rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/06/photo.jpg"></p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/06/photo.jpg' => function () use (&$runIndex, &$imageCalls) {
                $imageCalls++;
                // First run: every image call fails. Second run: image is
                // reachable. photo.jpg has no canonical probe because it
                // does not carry a numeric/-scaled suffix.
                if ($runIndex === 1) {
                    return Http::response(
                        UploadedFile::fake()->image('photo.jpg')->getContent(),
                        200,
                        ['Content-Type' => 'image/jpeg'],
                    );
                }

                return Http::response('', 404);
            },
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', '802')
            ->firstOrFail();
        $post = Post::query()->findOrFail($mapping->entity_id);

        // Source URL still in saved content, so media_complete must be false.
        $this->assertFalse(
            (bool) data_get($mapping->meta_json, 'media_complete', false),
            'media_complete must be false when an in-scope image failed',
        );
        $this->assertNotEmpty($mapping->meta_json['missed_in_scope_urls']);
        $this->assertGreaterThan(0, (int) ($mapping->meta_json['media_failed_count'] ?? 0));
        $this->assertStringContainsString('photo.jpg', (string) $post->content);

        // Second pass: identical source (unchanged checksum) but image is
        // now reachable. No --force flag, normal re-run.
        $runIndex = 1;
        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $mapping->refresh();
        $post->refresh();
        $this->assertTrue(
            (bool) data_get($mapping->meta_json, 'media_complete', false),
            'media_complete must be true after successful retry',
        );
        $this->assertSame([], $mapping->meta_json['missed_in_scope_urls']);
        $this->assertSame(0, (int) ($mapping->meta_json['media_failed_count'] ?? 0));
        $this->assertStringNotContainsString('old.test/wp-content/uploads', (string) $post->content);
        $this->assertNotEmpty($post->media_items, 'media_items should record the localized image');
    }

    public function test_legacy_mapping_without_media_complete_skips_when_content_already_local(): void
    {
        Storage::fake('public');
        $sourceContent = '<p>Sudah lokal.</p>';
        $checksum = sha1(json_encode([
            'Pengumuman Lama',
            $sourceContent,
            '',
            'publish',
            [],
            [],
            false,
            null,
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        // Seed a legacy mapping with entity_id but no media_complete flag.
        // Save a post whose content has already been rewritten and contains
        // no in-scope source-site URLs, so retry should be skipped.
        $existingPost = Post::query()->create([
            'title' => 'Pengumuman Lama',
            'slug' => 'pengumuman-lama',
            'excerpt' => '',
            'content' => '<p>Sudah lokal.</p><p><img src="/storage/imports/wordpress/2026/06/already.jpg" alt=""></p>',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'published_at' => now(),
            'featured_image_disk' => 'public',
            'media_items' => [],
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_base_url' => 'https://old.test',
            'source_path' => '/',
            'status' => 'running',
            'started_at' => now(),
        ]);

        ImportMapping::query()->create([
            'import_run_id' => $run->id,
            'source_type' => 'wordpress-rest:post',
            'source_id' => '803',
            'entity_type' => 'post',
            'entity_id' => $existingPost->id,
            'checksum' => $checksum,
            'meta_json' => [
                'source_url' => 'https://old.test/pengumuman-lama/',
                'slug' => 'pengumuman-lama',
                'categories' => [],
                'tags' => [],
                'sticky' => false,
                // Deliberately missing media_complete to simulate a legacy
                // mapping from before ticket 02.
            ],
        ]);

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 803,
                    'date' => '2026-06-01T08:00:00',
                    'slug' => 'pengumuman-lama',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Pengumuman Lama'],
                    'content' => ['rendered' => $sourceContent],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        // Post must remain untouched: no new file written, same content body.
        $existingPost->refresh();
        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', '803')
            ->firstOrFail();
        $latestRun = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->firstOrFail();

        Storage::disk('public')->assertMissing('imports/wordpress/2026/06/already.jpg');
        $this->assertSame(0, $latestRun->imported_count, 'legacy local post should not be re-imported');
        $this->assertSame(1, $latestRun->skipped_count, 'legacy local post should be counted as skipped');
        $this->assertTrue((bool) data_get($mapping->meta_json, 'media_complete'), 'legacy mapping should be forward-filled as media complete');
        $this->assertStringContainsString('Sudah lokal.', (string) $existingPost->content);
        $this->assertStringContainsString('/storage/imports/wordpress/2026/06/already.jpg', (string) $existingPost->content);
        $this->assertSame(1, Post::query()->count(), 'no new post must be created');
        $this->assertSame(0, MediaFile::query()->count(), 'no media must be re-downloaded');
    }

    public function test_media_items_persisted_with_id_file_path_source_and_canonical(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 804,
                    'date' => '2026-06-01T08:00:00',
                    'slug' => 'pengumuman-dengan-gambar',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Pengumuman Dengan Gambar'],
                    'content' => [
                        'rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/06/photo-819x1024.png" alt=""></p>',
                    ],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            // Canonical (unsized) candidate is the one storage probes.
            'old.test/wp-content/uploads/2026/06/photo.png' => Http::response(
                UploadedFile::fake()->image('photo.png')->getContent(),
                200,
                ['Content-Type' => 'image/png'],
            ),
            'old.test/wp-content/uploads/2026/06/photo-819x1024.png' => Http::response(
                UploadedFile::fake()->image('photo-819x1024.png')->getContent(),
                200,
                ['Content-Type' => 'image/png'],
            ),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'pengumuman-dengan-gambar')->firstOrFail();
        $this->assertNotEmpty($post->media_items, 'media_items must be populated for localized inline image');

        $entry = $post->media_items[0];
        $this->assertArrayHasKey('id', $entry, 'media_items entry must include MediaFile id');
        $this->assertSame('wordpress-rest', $entry['source']);
        $this->assertArrayHasKey('file_path', $entry);
        $this->assertArrayHasKey('original_url', $entry);
        $this->assertArrayHasKey('canonical_url', $entry);

        // Entry id must match a real MediaFile row.
        $media = MediaFile::query()->find((int) $entry['id']);
        $this->assertNotNull($media, 'media_items id must reference an existing MediaFile row');
        // MediaFile stores its under-disk path on the `path` column.
        $this->assertNotEmpty($media->path, 'MediaFile row must reference a stored image path');
    }

    public function test_featured_media_only_post_persists_media_item_usage(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 807,
                    'date' => '2026-06-01T08:00:00',
                    'slug' => 'featured-only',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Featured Only'],
                    'content' => ['rendered' => '<p>Tidak ada gambar inline.</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                    'featured_media' => 900,
                    '_embedded' => [
                        'wp:featuredmedia' => [[
                            'id' => 900,
                            'source_url' => 'https://old.test/wp-content/uploads/2026/06/featured-only.jpg',
                            'alt_text' => 'Featured only',
                            'mime_type' => 'image/jpeg',
                            'title' => ['rendered' => 'Featured Only'],
                        ]],
                    ],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/06/featured-only.jpg' => Http::response(
                UploadedFile::fake()->image('featured-only.jpg')->getContent(),
                200,
                ['Content-Type' => 'image/jpeg'],
            ),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'featured-only')->firstOrFail();
        $this->assertSame('imports/wordpress/2026/06/featured-only.jpg', $post->featured_image_path);
        $this->assertNotEmpty($post->media_items, 'featured-only import must still populate media_items usage');

        $entry = $post->media_items[0];
        $media = MediaFile::query()->findOrFail((int) $entry['id']);

        $this->assertSame('imports/wordpress/2026/06/featured-only.jpg', $entry['file_path']);
        $this->assertSame($post->featured_image_path, $entry['file_path']);
        $this->assertSame('wordpress-rest', $entry['source']);
        $this->assertSame('https://old.test/wp-content/uploads/2026/06/featured-only.jpg', $entry['original_url']);
        $this->assertSame('https://old.test/wp-content/uploads/2026/06/featured-only.jpg', $entry['canonical_url']);
        $this->assertSame($entry['file_path'], $media->path);
    }

    public function test_inline_fallback_featured_image_works_with_persisted_media_items(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 805,
                    'date' => '2026-06-01T08:00:00',
                    'slug' => 'inline-featured-fallback',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Inline Featured Fallback'],
                    'content' => [
                        'rendered' => '<p><img src="https://old.test/wp-content/uploads/2026/06/lead.png" alt="Lead"></p>',
                    ],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                    'featured_media' => 0,
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-content/uploads/2026/06/lead.png' => Http::response(
                UploadedFile::fake()->image('lead.png')->getContent(),
                200,
                ['Content-Type' => 'image/png'],
            ),
        ]);

        $this->artisan('wordpress:import-rest', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();

        $post = Post::query()->where('slug', 'inline-featured-fallback')->firstOrFail();
        // Inline fallback promotes the first localized ref to featured.
        $this->assertSame('imports/wordpress/2026/06/lead.png', $post->featured_image_path);
        Storage::disk('public')->assertExists('imports/wordpress/2026/06/lead.png');

        // media_items should also include that same image (idempotency
        // across featured image promotion and inline usage).
        $this->assertNotEmpty($post->media_items);
        $this->assertSame(
            $post->featured_image_path,
            $post->media_items[0]['file_path'],
            'media_items entry file_path must match featured image storage path',
        );
    }

    public function test_rest_import_meta_json_carries_page_limit_and_existing_keys(): void
    {
        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 901,
                    'date' => '2026-07-01T08:00:00',
                    'slug' => 'meta-page-limit',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Meta Page Limit'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $this->artisan('wordpress:import-rest', [
            'baseUrl' => 'https://old.test',
            '--page' => 2,
            '--limit' => 5,
            '--no-pages' => true,
            '--only-type' => 'post',
        ])->assertSuccessful();

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $meta = $run->meta_json ?? [];

        // New keys (ticket 03 contract).
        $this->assertSame(2, $meta['page']);
        $this->assertSame(5, $meta['limit']);

        // Existing keys preserved.
        $this->assertArrayHasKey('dry_run', $meta);
        $this->assertArrayHasKey('processed', $meta);
        $this->assertArrayHasKey('total_posts', $meta);
        $this->assertArrayHasKey('total_pages', $meta);
        $this->assertArrayHasKey('with_pages', $meta);
        $this->assertArrayHasKey('only_type', $meta);
        $this->assertSame('post', $meta['only_type']);
        $this->assertFalse((bool) $meta['with_pages']);

        // Media summary keys from tickets 01/02 stay present.
        $this->assertArrayHasKey('media_success', $meta);
        $this->assertArrayHasKey('media_skipped', $meta);
        $this->assertArrayHasKey('media_failed', $meta);
        $this->assertArrayHasKey('warning_count', $meta);
        $this->assertArrayHasKey('missed_in_scope_url_count', $meta);
        $this->assertArrayHasKey('missed_in_scope_urls', $meta);
        $this->assertArrayHasKey('media_warnings', $meta);
    }

    public function test_rest_import_default_handle_cannot_import_pages(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
            'old.test/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 902,
                    'date' => '2026-07-01T08:00:00',
                    'slug' => 'job-default-post',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Job Default Post'],
                    'content' => ['rendered' => '<p>Isi</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
            'old.test/wp-json/wp/v2/pages*' => Http::response([
                [
                    'id' => 903,
                    'date' => '2026-07-01T08:00:00',
                    'slug' => 'job-default-page',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Job Default Page'],
                    'content' => ['rendered' => '<p>Laman</p>'],
                    'parent' => 0,
                    'menu_order' => 1,
                    'featured_media' => 0,
                ],
            ], 500, []),
        ]);

        // Drive the job's handle() directly with its default constructor.
        $job = new ImportWordPressMedia('https://old.test');
        $job->handle(app(WordPressRestImporter::class));

        // Posts-only default: post imported, page never requested.
        $this->assertSame(1, Post::query()->where('slug', 'job-default-post')->count());
        $this->assertSame(0, Post::query()->where('post_type', 'page')->count());

        $run = ImportRun::query()->where('source_type', 'wordpress-rest')->latest('id')->first();
        $this->assertSame('post', $run->meta_json['only_type']);
        $this->assertFalse((bool) $run->meta_json['with_pages']);
    }

    public function test_rest_import_media_job_rejects_page_scope(): void
    {
        $job = new ImportWordPressMedia('https://old.test', 1, null, false, 'page', true);

        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('limited to posts');

        $job->handle(app(WordPressRestImporter::class));
    }
}
