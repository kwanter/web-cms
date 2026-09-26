<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use App\Services\Media\Actions\MediaUploadAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Tests\TestCase;

class UploadAttachmentTest extends TestCase
{
    use RefreshDatabase;

    private const PDF_BYTES = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Size 1 /Root 1 0 R >>\n%%EOF";

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('local');
    }

    public function test_attachment_upload_records_media_file(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
            'file' => UploadedFile::fake()->create('dokumen.pdf', 512, 'application/pdf'),
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'dokumen.pdf')
            ->assertJsonPath('data.mime_type', 'application/pdf');

        $url = $response->json('data.url');
        $this->assertStringStartsWith('/storage/attachments/', $url);

        $mediaFile = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('attachments', dirname($mediaFile->path));
        $this->assertSame('local', $mediaFile->disk);
        $this->assertSame($user->id, $mediaFile->uploaded_by);
        Storage::disk('local')->assertExists($mediaFile->path);
        Storage::disk('public')->assertMissing($mediaFile->path);
    }

    public function test_attachment_upload_rejects_non_allowlisted_mime(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
            'file' => UploadedFile::fake()->create('evil.html', 512, 'text/html'),
        ])->assertUnprocessable();
    }

    public function test_media_library_pdf_is_private_with_stable_logical_url(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/media-files', [
            'file' => UploadedFile::fake()->create('library.pdf', 1, 'application/pdf'),
        ]);

        $response->assertCreated();
        $file = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('local', $file->disk);
        $this->assertSame('/storage/'.$file->path, $response->json('data.url'));
        Storage::disk('local')->assertExists($file->path);
        Storage::disk('public')->assertMissing($file->path);
    }

    public function test_non_pdf_attachment_remains_public(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
            'file' => UploadedFile::fake()->create('minutes.txt', 1, 'text/plain'),
        ]);

        $response->assertCreated();
        $file = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('public', $file->disk);
        $this->assertSame('/storage/'.$file->path, $response->json('data.url'));
        Storage::disk('public')->assertExists($file->path);
        Storage::disk('local')->assertMissing($file->path);
    }

    public function test_pdf_content_stays_private_regardless_of_misleading_filename(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/media-files', [
            'file' => UploadedFile::fake()->createWithContent('notes.txt', self::PDF_BYTES),
        ]);

        $response->assertCreated();
        $file = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('local', $file->disk);
        Storage::disk('local')->assertExists($file->path);
        Storage::disk('public')->assertMissing($file->path);
        Storage::disk('public')->assertDirectoryEmpty('/');
    }

    public function test_pdf_upload_does_not_shadow_an_existing_public_file(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);
        $upload = UploadedFile::fake()->create('collision.pdf', 1, 'application/pdf');
        $existingPath = $upload->hashName('attachments');
        Storage::disk('public')->put($existingPath, 'original public bytes');

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
            'file' => $upload,
        ]);

        $response->assertCreated();
        $file = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertNotSame($existingPath, $file->path);
        $this->assertSame('original public bytes', Storage::disk('public')->get($existingPath));
        Storage::disk('local')->assertExists($file->path);
        Storage::disk('public')->assertMissing($file->path);
    }

    public function test_published_uploaded_pdf_is_readable_from_its_logical_url(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);
        $pdfBytes = "%PDF-1.4\npublished upload";

        $upload = $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
            'file' => UploadedFile::fake()->createWithContent('published.pdf', $pdfBytes),
        ]);

        $upload->assertCreated();
        $url = $upload->json('data.url');
        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="'.$url.'">read PDF</a></p>',
        ]);

        $response = $this->get($url);

        $response->assertOk();
        $this->assertSame($pdfBytes, $response->streamedContent());
        Storage::disk('public')->assertMissing(MediaFile::query()->firstOrFail()->path);
    }

    public function test_pdf_upload_fails_without_overwriting_when_no_safe_path_exists(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);
        Str::createRandomStringsUsing(fn (int $length): string => str_repeat('A', $length));

        try {
            $upload = UploadedFile::fake()->create('collision.pdf', 1, 'application/pdf');
            $existingPath = $upload->hashName('attachments');
            Storage::disk('public')->put($existingPath, 'unchanged public bytes');

            $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
                'file' => $upload,
            ])->assertStatus(500);

            $this->assertSame('unchanged public bytes', Storage::disk('public')->get($existingPath));
            Storage::disk('local')->assertMissing($existingPath);
            $this->assertDatabaseCount('media_files', 0);
        } finally {
            Str::createRandomStringsNormally();
        }
    }

    public function test_failed_private_write_preserves_original_error_and_leaves_no_media_row(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);
        $fixture = UploadedFile::fake()->createWithContent('broken.pdf', "%PDF-1.4\nbroken");
        $upload = new class($fixture->getPathname(), 'broken.pdf', 'application/pdf', null, true) extends UploadedFile
        {
            public function storeAs($path, $name = null, $options = [])
            {
                return false;
            }
        };

        try {
            app(MediaUploadAction::class)->execute($upload, [], $user->id, 'attachments');
            $this->fail('A failed disk write must throw.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Unable to store uploaded media.', $exception->getMessage());
        }

        $this->assertDatabaseCount('media_files', 0);
    }
}
