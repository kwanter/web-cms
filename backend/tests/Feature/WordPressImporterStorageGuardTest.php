<?php

namespace Tests\Feature;

use App\Models\ImportRun;
use App\Models\MediaFile;
use App\Models\Post;
use App\Support\Imports\WordPressRestImporter;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class WordPressImporterStorageGuardTest extends TestCase
{
    use RefreshDatabase;

    private const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

    private const PDF_BYTES = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Size 1 /Root 1 0 R >>\n%%EOF";

    private function importer(): WordPressRestImporter
    {
        return new class extends WordPressRestImporter
        {
            public function extractImageMimeForTest(string $ct, ?string $body = null): ?string
            {
                return $this->extractImageMime($ct, $body);
            }

            public function isSafeStoredExtensionForTest(string $path): bool
            {
                return $this->isSafeStoredExtension($path);
            }
        };
    }

    public function test_spoofed_image_header_with_php_body_is_rejected(): void
    {
        $this->assertNull($this->importer()->extractImageMimeForTest(
            'image/jpeg',
            '<?php echo "pwned"; ?>'
        ));
    }

    public function test_image_header_with_real_png_body_is_accepted(): void
    {
        $this->assertSame('image/jpeg', $this->importer()->extractImageMimeForTest(
            'image/jpeg',
            base64_decode(self::PNG_1PX)
        ));
    }

    public function test_non_image_header_is_rejected_even_with_png_body(): void
    {
        $this->assertNull($this->importer()->extractImageMimeForTest(
            'text/html',
            base64_decode(self::PNG_1PX)
        ));
    }

    public function test_executable_extensions_are_blocklisted(): void
    {
        $imp = $this->importer();
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/shell.php'));
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/x.svg'));
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/x.html'));
        $this->assertFalse($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/x.phtml'));
        $this->assertTrue($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/photo.jpg'));
        $this->assertTrue($imp->isSafeStoredExtensionForTest('imports/wordpress/2024/01/photo.webp'));
    }

    public function test_verified_pdf_import_stores_only_privately_and_reads_when_published(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        Http::fake([
            'https://old.test/wp-content/uploads/2026/05/sop.pdf' => Http::response(self::PDF_BYTES, 200, ['Content-Type' => 'application/pdf']),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $result = $this->mediaImporter()->localizeForTest(
            '<p><a href="https://old.test/wp-content/uploads/2026/05/sop.pdf">SOP</a></p>',
            'https://old.test',
            $run,
        );

        $this->assertSame('localized', $result['refs'][0]['disposition']);

        $media = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('local', $media->disk);
        $this->assertSame('application/pdf', $media->mime_type);
        $this->assertSame('media/wordpress/2026/05/sop.pdf', $media->path);
        Storage::disk('local')->assertExists($media->path);
        Storage::disk('public')->assertDirectoryEmpty('/');

        // The anchor is rewritten to the stable logical URL, which serves
        // bytes only once a published post references the imported PDF.
        $this->assertStringContainsString('/storage/media/wordpress/2026/05/sop.pdf', $result['html']);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/'.$media->path.'">SOP</a></p>',
        ]);

        $response = $this->get('/storage/'.$media->path);
        $response->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $response->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF-', $response->streamedContent() ?? $response->getContent());
    }

    public function test_pdf_import_failure_leaves_no_orphan_on_either_disk(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        Http::fake([
            'https://old.test/wp-content/uploads/2026/05/sop.pdf' => Http::response(self::PDF_BYTES, 200, ['Content-Type' => 'application/pdf']),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        MediaFile::creating(function (): bool {
            throw new \RuntimeException('simulated DB failure during import');
        });

        $result = $this->mediaImporter()->localizeForTest(
            '<p><a href="https://old.test/wp-content/uploads/2026/05/sop.pdf">SOP</a></p>',
            'https://old.test',
            $run,
        );

        $this->assertSame('persistence_failed', $result['refs'][0]['disposition']);
        $this->assertSame(0, MediaFile::query()->count());
        Storage::disk('local')->assertDirectoryEmpty('/');
        Storage::disk('public')->assertDirectoryEmpty('/');
    }

    public function test_partial_private_storage_write_is_removed_when_put_returns_false(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        $realLocal = Storage::disk('local');
        $public = Storage::disk('public');
        $local = \Mockery::mock(FilesystemAdapter::class)->makePartial();
        $local->shouldReceive('exists')->andReturn(false);
        $local->shouldReceive('put')->andReturnUsing(function (string $path, string $contents) use ($realLocal): bool {
            $realLocal->put($path, substr($contents, 0, 8));

            return false;
        });
        $local->shouldReceive('delete')->andReturnUsing(fn (string $path): bool => $realLocal->delete($path));
        Storage::shouldReceive('disk')->with('public')->andReturn($public);
        Storage::shouldReceive('disk')->with('local')->andReturn($local);

        Http::fake([
            'https://old.test/wp-content/uploads/2026/05/sop.pdf' => Http::response(self::PDF_BYTES, 200, ['Content-Type' => 'application/pdf']),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $result = $this->mediaImporter()->localizeForTest(
            '<p><a href="https://old.test/wp-content/uploads/2026/05/sop.pdf">SOP</a></p>',
            'https://old.test',
            $run,
        );

        $this->assertSame('persistence_failed', $result['refs'][0]['disposition']);
        $this->assertSame(0, MediaFile::query()->count());
        $realLocal->assertDirectoryEmpty('/');
        $public->assertDirectoryEmpty('/');
    }

    public function test_verified_pdf_with_misleading_source_extension_gets_pdf_path(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        Http::fake([
            'https://old.test/wp-content/uploads/2026/05/sop.jpg' => Http::response(self::PDF_BYTES, 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $result = $this->mediaImporter()->localizeForTest(
            '<p><a href="https://old.test/wp-content/uploads/2026/05/sop.jpg">SOP</a></p>',
            'https://old.test',
            $run,
        );

        $this->assertSame('localized', $result['refs'][0]['disposition']);
        $media = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('application/pdf', $media->mime_type);
        $this->assertSame('media/wordpress/2026/05/sop.pdf', $media->path);
        // The operator-facing name is normalized too, so listings and the
        // delivery contract agree on the misleading source suffix.
        $this->assertSame('sop.pdf', $media->original_name);
        $this->assertStringContainsString('/storage/media/wordpress/2026/05/sop.pdf', $result['html']);
        Storage::disk('local')->assertExists($media->path);
        Storage::disk('public')->assertDirectoryEmpty('/');
    }

    public function test_non_pdf_import_stays_public(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        Http::fake([
            'https://old.test/wp-content/uploads/2026/05/foto.jpg' => Http::response(base64_decode(self::PNG_1PX), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $result = $this->mediaImporter()->localizeForTest(
            '<p><img src="https://old.test/wp-content/uploads/2026/05/foto.jpg" alt="Foto"></p>',
            'https://old.test',
            $run,
        );

        $this->assertSame('localized', $result['refs'][0]['disposition']);

        $media = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('public', $media->disk);
        $this->assertSame('imports/wordpress/2026/05/foto.jpg', $media->path);
        Storage::disk('public')->assertExists($media->path);
        Storage::disk('local')->assertDirectoryEmpty('/');
    }

    public function test_pdf_content_type_without_pdf_magic_is_not_imported_as_pdf(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        Http::fake([
            'https://old.test/wp-content/uploads/2026/05/fake.pdf' => Http::response(
                '<html>not a PDF</html>',
                200,
                ['Content-Type' => 'application/pdf'],
            ),
        ]);

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://old.test',
            'status' => 'running',
            'started_at' => now(),
        ]);

        $result = $this->mediaImporter()->localizeForTest(
            '<p><a href="https://old.test/wp-content/uploads/2026/05/fake.pdf">Fake PDF</a></p>',
            'https://old.test',
            $run,
        );

        $this->assertSame('non_image_skipped', $result['refs'][0]['disposition']);
        $this->assertSame(0, MediaFile::query()->count());
        Storage::disk('local')->assertDirectoryEmpty('/');
        Storage::disk('public')->assertDirectoryEmpty('/');
    }

    /**
     * The configured test disks use shared fixed roots across feature suites;
     * clear each fake before strict orphan assertions.
     */
    private function purgeFakeDisks(): void
    {
        foreach (['public', 'local'] as $disk) {
            Storage::disk($disk)->delete(Storage::disk($disk)->allFiles());
            foreach (Storage::disk($disk)->allDirectories() as $directory) {
                Storage::disk($disk)->deleteDirectory($directory);
            }
        }
    }

    private function mediaImporter(): WordPressRestImporter
    {
        return new class extends WordPressRestImporter
        {
            public function localizeForTest(string $html, string $baseUrl, ImportRun $run): array
            {
                $this->sourceHost = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));

                return $this->localizeContentMediaStructured($html, $baseUrl, $run);
            }
        };
    }
}
