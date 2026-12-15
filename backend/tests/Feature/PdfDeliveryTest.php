<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\PostPdfReference;
use App\Support\Media\PdfReferenceIndexer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\RouteCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PdfDeliveryTest extends TestCase
{
    use RefreshDatabase;

    private const PDF_BYTES = "%PDF-1.4\nPDFBYTES";

    private const PDF_PATH = 'attachments/report.pdf';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Storage::fake('public');
    }

    private function seedPublishedPdf(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/attachments/report.pdf">report</a></p>',
        ]);
    }

    public function test_published_pdf_attachment_is_served_with_pdf_bytes(): void
    {
        $this->seedPublishedPdf();

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertOk();
        $this->assertSame(self::PDF_BYTES, $response->streamedContent() ?? $response->getContent());
        $this->assertStringContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
    }

    public function test_head_request_returns_headers_without_body(): void
    {
        $this->seedPublishedPdf();

        $response = $this->call('HEAD', '/storage/attachments/report.pdf');

        $response->assertOk();
        $this->assertSame('', $response->getContent());
        $this->assertStringContainsString('application/pdf', $response->headers->get('Content-Type', ''));
    }

    public function test_range_request_returns_partial_content(): void
    {
        $this->seedPublishedPdf();

        $response = $this->call('GET', '/storage/attachments/report.pdf', [], [], [], [
            'HTTP_RANGE' => 'bytes=0-3',
        ]);

        $response->assertStatus(206);
        $this->assertSame(substr(self::PDF_BYTES, 0, 4), $response->streamedContent());
        $this->assertStringContainsString(
            'bytes 0-3/'.strlen(self::PDF_BYTES),
            $response->headers->get('Content-Range', '')
        );
    }

    public function test_draft_only_pdf_is_not_publicly_served(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'draft',
            'post_type' => 'post',
            'published_at' => null,
            'content' => '<p><a href="/storage/attachments/report.pdf">report</a></p>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_unknown_pdf_path_returns_not_found(): void
    {
        $response = $this->get('/storage/attachments/no-such-file.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_deleted_pdf_returns_not_found(): void
    {
        $this->seedPublishedPdf();

        MediaFile::query()->firstOrFail()->delete();
        Storage::disk('local')->delete(self::PDF_PATH);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_traversal_pdf_path_is_rejected(): void
    {
        $this->seedPublishedPdf();

        $response = $this->get('/storage/attachments/%2e%2e/report.pdf');

        $response->assertStatus(400);
    }

    public function test_compiled_routes_reject_storage_dot_segments_only_for_read_methods(): void
    {
        $routes = Route::getRoutes();
        if ($routes instanceof RouteCollection) {
            Route::setCompiledRoutes($routes->compile());
        }

        $path = '/storage/attachments/%2e%2e/report.pdf';
        foreach (['GET', 'HEAD'] as $method) {
            $response = $this->call($method, $path);
            $response->assertStatus(400)->assertContent('')->assertHeader('X-Content-Type-Options', 'nosniff');
            $this->assertStringContainsString('private', $response->headers->get('Cache-Control', ''));
            $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        }

        $this->post($path)->assertStatus(405);
    }

    public function test_draft_denial_includes_private_no_store_without_pdf_bytes(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'draft',
            'post_type' => 'post',
            'published_at' => null,
            'content' => '<p><a href="/storage/attachments/report.pdf">report</a></p>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        $this->assertSame('', $response->getContent());
        $this->assertStringNotContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_unknown_path_denial_includes_private_no_store_without_pdf_bytes(): void
    {
        $response = $this->get('/storage/attachments/no-such-file.pdf');

        $response->assertNotFound();
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        $this->assertSame('', $response->getContent());
        $this->assertStringNotContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_deleted_pdf_denial_includes_private_no_store_without_pdf_bytes(): void
    {
        $this->seedPublishedPdf();

        MediaFile::query()->firstOrFail()->delete();
        Storage::disk('local')->delete(self::PDF_PATH);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        $this->assertSame('', $response->getContent());
        $this->assertStringNotContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_traversal_rejection_includes_private_no_store_without_pdf_bytes(): void
    {
        $this->seedPublishedPdf();

        $response = $this->get('/storage/attachments/%2e%2e/report.pdf');

        $response->assertStatus(400);
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        $this->assertSame('', $response->getContent());
        $this->assertStringNotContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_multi_range_request_returns_416_with_sized_content_range_and_without_pdf_content_type(): void
    {
        $this->seedPublishedPdf();

        $size = strlen(self::PDF_BYTES);

        $response = $this->call('GET', '/storage/attachments/report.pdf', [], [], [], [
            'HTTP_RANGE' => 'bytes=0-1,3-4',
        ]);

        $response->assertStatus(416);
        $this->assertSame('bytes */'.$size, $response->headers->get('Content-Range', ''));
        $this->assertStringNotContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_range_start_beyond_size_returns_416_with_sized_content_range_and_without_pdf_content_type(): void
    {
        $this->seedPublishedPdf();

        $size = strlen(self::PDF_BYTES);

        $response = $this->call('GET', '/storage/attachments/report.pdf', [], [], [], [
            'HTTP_RANGE' => 'bytes=9999-',
        ]);

        $response->assertStatus(416);
        $this->assertSame('bytes */'.$size, $response->headers->get('Content-Range', ''));
        $this->assertStringNotContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_published_anchor_with_page_fragment_grants_pdf_bytes(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/attachments/report.pdf#page=2">report</a></p>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertOk();
        $this->assertSame(self::PDF_BYTES, $response->streamedContent() ?? $response->getContent());
        $this->assertStringContainsString('application/pdf', $response->headers->get('Content-Type', ''));
    }

    public function test_query_bearing_stored_anchor_denies_pdf_bytes(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/attachments/report.pdf?download=1">report</a></p>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_external_host_stored_anchor_denies_pdf_bytes(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="https://evil.example/storage/attachments/report.pdf">report</a></p>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    /**
     * Raw DB writes bypass model events, so the PDF reference index must be
     * rebuilt from the stored content before asserting the access decision.
     */
    private function reindexPdfReferences(): void
    {
        $post = Post::query()->firstOrFail();
        PostPdfReference::query()->where('post_id', $post->id)->delete();

        foreach (PdfReferenceIndexer::pathsFor($post->content) as $path) {
            PostPdfReference::query()->create(['post_id' => $post->id, 'path' => $path]);
        }
    }

    public function test_scheme_without_host_cannot_grant_pdf_access(): void
    {
        $this->seedPublishedPdf();

        DB::table('posts')->where('id', Post::query()->firstOrFail()->id)->update([
            'content' => '<a href="javascript:/storage/attachments/report.pdf">report</a>',
        ]);
        $this->reindexPdfReferences();

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_protocol_relative_anchor_cannot_grant_pdf_access(): void
    {
        $this->seedPublishedPdf();

        DB::table('posts')->where('id', Post::query()->firstOrFail()->id)->update([
            'content' => '<a href="//localhost/storage/attachments/report.pdf">report</a>',
        ]);
        $this->reindexPdfReferences();

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_request_query_cannot_grant_pdf_access(): void
    {
        $this->seedPublishedPdf();

        $response = $this->get('/storage/attachments/report.pdf?download=1');

        $response->assertNotFound();
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_configured_storage_origin_anchor_grants_pdf_access(): void
    {
        $this->seedPublishedPdf();

        $origin = rtrim((string) config('filesystems.disks.public.url'), '/');
        DB::table('posts')->where('id', Post::query()->firstOrFail()->id)->update([
            'content' => '<a href="'.$origin.'/attachments/report.pdf#page=2">report</a>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertOk();
        $this->assertSame(self::PDF_BYTES, $response->streamedContent());
    }

    public function test_lookalike_path_anchor_denies_pdf_bytes(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/attachments/report.pdf-copy">report</a></p>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_scheduled_post_anchor_denies_pdf_bytes(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->addDay(),
            'content' => '<p><a href="/storage/attachments/report.pdf">report</a></p>',
        ]);

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_soft_deleted_post_anchor_denies_pdf_bytes(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        $post = Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/attachments/report.pdf">report</a></p>',
        ]);
        $post->delete();

        $response = $this->get('/storage/attachments/report.pdf');

        $response->assertNotFound();
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    public function test_symlink_escape_denies_without_pdf_bytes(): void
    {
        $root = Storage::disk('local')->path('');

        $this->assertTrue(is_dir($root) || mkdir($root, 0777, true));

        $outside = tempnam(sys_get_temp_dir(), 'pdf-outside-');
        $this->assertNotFalse($outside);
        file_put_contents($outside, '%PDF-1.4 OUTSIDE');

        $linkDir = $root.DIRECTORY_SEPARATOR.'attachments';
        $this->assertTrue(is_dir($linkDir) || mkdir($linkDir, 0777, true));

        $link = $linkDir.DIRECTORY_SEPARATOR.'evil.pdf';
        if (file_exists($link) || is_link($link)) {
            unlink($link);
        }
        $this->assertTrue(symlink($outside, $link));

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => 'attachments/evil.pdf',
        ]);

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/attachments/evil.pdf">evil</a></p>',
        ]);

        try {
            $response = $this->get('/storage/attachments/evil.pdf');

            $response->assertNotFound();
            $this->assertStringNotContainsString('%PDF', $response->getContent());
            $this->assertStringNotContainsString('OUTSIDE', $response->getContent());
        } finally {
            if (is_link($link)) {
                unlink($link);
            }
            if (is_file($outside)) {
                unlink($outside);
            }
        }
    }

    public function test_shared_pdf_reference_survives_first_removal_and_denies_after_last_removal(): void
    {
        Storage::disk('local')->put(self::PDF_PATH, self::PDF_BYTES);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => self::PDF_PATH,
        ]);

        $anchor = '<p><a href="/storage/attachments/report.pdf">report</a></p>';

        $first = Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => $anchor,
        ]);

        $second = Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => $anchor,
        ]);

        $readable = $this->get('/storage/attachments/report.pdf');
        $readable->assertOk();
        $this->assertSame(self::PDF_BYTES, $readable->streamedContent() ?? $readable->getContent());

        $first->update(['status' => 'draft']);
        $first->refresh();
        $this->assertSame('draft', $first->status);
        $this->assertDatabaseHas('posts', ['id' => $first->id, 'status' => 'draft']);
        $this->assertDatabaseHas('posts', ['id' => $second->id, 'status' => 'published']);

        $stillReadable = $this->get('/storage/attachments/report.pdf');
        $stillReadable->assertOk();
        $this->assertSame(self::PDF_BYTES, $stillReadable->streamedContent() ?? $stillReadable->getContent());
        $this->assertStringContainsString('application/pdf', $stillReadable->headers->get('Content-Type', ''));

        $stillReadableHead = $this->call('HEAD', '/storage/attachments/report.pdf');
        $stillReadableHead->assertOk();
        $this->assertSame('', $stillReadableHead->getContent());
        $this->assertStringContainsString('application/pdf', $stillReadableHead->headers->get('Content-Type', ''));

        $stillReadableRange = $this->call('GET', '/storage/attachments/report.pdf', [], [], [], [
            'HTTP_RANGE' => 'bytes=0-3',
        ]);
        $stillReadableRange->assertStatus(206);
        $this->assertSame(substr(self::PDF_BYTES, 0, 4), $stillReadableRange->streamedContent());

        $second->update(['content' => '<p>No attachment link remains.</p>']);
        $second->refresh();
        $this->assertSame('published', $second->status);
        $this->assertStringNotContainsString('/storage/attachments/report.pdf', $second->content);
        $this->assertDatabaseHas('posts', ['id' => $second->id, 'status' => 'published']);

        $denied = $this->get('/storage/attachments/report.pdf');
        $denied->assertNotFound();
        $this->assertSame('', $denied->getContent());
        $this->assertStringNotContainsString('application/pdf', $denied->headers->get('Content-Type', ''));
        $this->assertStringContainsString('private', $denied->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $denied->headers->get('Cache-Control', ''));

        $deniedHead = $this->call('HEAD', '/storage/attachments/report.pdf');
        $deniedHead->assertNotFound();
        $this->assertStringContainsString('private', $deniedHead->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $deniedHead->headers->get('Cache-Control', ''));
        $this->assertSame('', $deniedHead->getContent());
        $this->assertStringNotContainsString('application/pdf', $deniedHead->headers->get('Content-Type', ''));

        $deniedRange = $this->call('GET', '/storage/attachments/report.pdf', [], [], [], [
            'HTTP_RANGE' => 'bytes=0-3',
        ]);
        $deniedRange->assertNotFound();
        $this->assertStringContainsString('private', $deniedRange->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $deniedRange->headers->get('Cache-Control', ''));
        $this->assertSame('', $deniedRange->getContent());
        $this->assertStringNotContainsString('application/pdf', $deniedRange->headers->get('Content-Type', ''));
    }
}
