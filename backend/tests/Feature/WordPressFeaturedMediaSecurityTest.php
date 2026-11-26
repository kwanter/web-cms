<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\ImportRun;
use App\Models\MediaFile;
use App\Support\Imports\WordPress\WordPressImportContext;
use App\Support\Imports\WordPress\WordPressMediaImporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class WordPressFeaturedMediaSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_download_featured_media_rejects_svg_php_spoofed_bytes_and_off_host_urls(): void
    {
        Storage::fake('public');

        Http::fake([
            'old.test/wp-content/uploads/2026/06/evil.svg' => Http::response(
                '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
                200,
                ['Content-Type' => 'image/jpeg']
            ),
            'old.test/wp-content/uploads/2026/06/shell.php' => Http::response(
                UploadedFile::fake()->image('polyglot.png')->getContent(),
                200,
                ['Content-Type' => 'image/png']
            ),
            'old.test/wp-content/uploads/2026/06/fake-image.jpg' => Http::response(
                '<html><script>alert(1)</script></html>',
                200,
                ['Content-Type' => 'image/jpeg']
            ),
            'evil.test/wp-content/uploads/2026/06/external.jpg' => Http::response(
                UploadedFile::fake()->image('external.jpg')->getContent(),
                200,
                ['Content-Type' => 'image/jpeg']
            ),
        ]);

        $ctx = new WordPressImportContext;
        $ctx->baseUrl = 'https://old.test';
        $ctx->sourceHost = 'old.test';
        $importer = new WordPressMediaImporter($ctx, static function (): void {});

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $this->assertNull($importer->downloadFeaturedMedia(
            'https://old.test/wp-content/uploads/2026/06/evil.svg',
            $run,
            ['mime_type' => 'image/svg+xml']
        ));
        $this->assertNull($importer->downloadFeaturedMedia(
            'https://old.test/wp-content/uploads/2026/06/shell.php',
            $run,
            ['mime_type' => 'image/png']
        ));
        $this->assertNull($importer->downloadFeaturedMedia(
            'https://old.test/wp-content/uploads/2026/06/fake-image.jpg',
            $run,
            ['mime_type' => 'image/jpeg']
        ));
        $this->assertNull($importer->downloadFeaturedMedia(
            'https://evil.test/wp-content/uploads/2026/06/external.jpg',
            $run,
            ['mime_type' => 'image/jpeg']
        ));

        Storage::disk('public')->assertMissing('imports/wordpress/2026/06/evil.svg');
        Storage::disk('public')->assertMissing('imports/wordpress/2026/06/shell.php');
        Storage::disk('public')->assertMissing('imports/wordpress/2026/06/fake-image.jpg');
        Storage::disk('public')->assertMissing('imports/wordpress/2026/06/external.jpg');
        $this->assertSame(0, MediaFile::query()->count());
    }
}
