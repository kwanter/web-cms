<?php

namespace Tests\Feature;

use App\Models\ImportMapping;
use App\Models\MediaFile;
use App\Models\Post;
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
}
