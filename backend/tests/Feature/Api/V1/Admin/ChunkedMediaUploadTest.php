<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\User;
use App\Services\Media\ChunkedUploadService;
use App\Support\AllowedUploads;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ChunkedMediaUploadTest extends TestCase
{
    use RefreshDatabase;

    private const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Storage::fake('public');
    }

    public function test_init_requires_authentication_and_allows_both_admin_tiers(): void
    {
        $this->postJson('/api/v1/admin/media-files/uploads', [
            'filename' => 'video.mp4',
            'size' => 1024,
            'context' => 'gallery',
        ])->assertStatus(401);

        $this->postJson('/api/v1/admin/media-files/uploads/not-a-uuid/complete')
            ->assertStatus(401);

        $staff = User::factory()->create(['role' => 'staff_humas']);

        // Authenticated non-UUID uploadId fails closed with 404 before any disk lookup.
        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads/not-a-uuid/complete')
            ->assertNotFound();

        $response = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'video.mp4',
                'size' => AllowedUploads::MAX_MEDIA_UPLOAD_BYTES,
                'context' => 'gallery',
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'data' => ['upload_id', 'chunk_size', 'total_chunks', 'max_file_size', 'expires_at'],
            ])
            ->assertJsonPath('data.max_file_size', AllowedUploads::MAX_MEDIA_UPLOAD_BYTES);
    }

    public function test_init_validates_size_bounds_and_allowed_extensions(): void
    {
        $admin = User::factory()->admin()->create();

        // > 100 MiB rejected
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'oversized.mp4',
                'size' => AllowedUploads::MAX_MEDIA_UPLOAD_BYTES + 1,
                'context' => 'gallery',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('size');

        // Zero bytes rejected
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'empty.mp4',
                'size' => 0,
                'context' => 'library',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('size');

        // Disallowed dangerous extensions rejected fast at init
        foreach (['evil.svg', 'shell.php', 'clip.mov'] as $badForGallery) {
            $this->actingAs($admin, 'sanctum')
                ->postJson('/api/v1/admin/media-files/uploads', [
                    'filename' => $badForGallery,
                    'size' => 1024,
                    'context' => 'gallery',
                ])
                ->assertStatus(422)
                ->assertJsonValidationErrors('filename');
        }

        // .mov is permitted for gallery_batch
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'clip.mov',
                'size' => 1024,
                'context' => 'gallery_batch',
            ])
            ->assertCreated();
    }

    public function test_chunked_upload_completes_multi_chunk_png_for_library_and_gallery(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $pngBytes = base64_decode(self::PNG_1PX, true);
        $this->assertIsString($pngBytes);
        // Append trailing padding bytes after IEND? Better: duplicate a real > MIN_CHUNK_BYTES payload
        // by padding PNG tEXt or using > 5 MiB only if chunk_size is DEFAULT_CHUNK_BYTES.
        // Build a valid PNG padded past 5 MiB + 123 bytes so default ini triggers 2 HTTP chunks.
        $chunkSize = app(ChunkedUploadService::class)->resolveChunkSize();
        $padLen = max(0, $chunkSize + 256 - strlen($pngBytes));
        $largePng = $pngBytes.str_repeat('A', $padLen);
        $totalSize = strlen($largePng);

        $init = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'large-photo.png',
                'size' => $totalSize,
                'context' => 'gallery',
            ])
            ->assertCreated()
            ->json('data');

        $uploadId = $init['upload_id'];
        $this->assertGreaterThanOrEqual(2, $init['total_chunks']);

        for ($i = 0; $i < $init['total_chunks']; $i++) {
            $slice = substr($largePng, $i * $init['chunk_size'], $init['chunk_size']);
            $part = UploadedFile::fake()->createWithContent("part-{$i}.bin", $slice);

            $this->actingAs($staff, 'sanctum')
                ->post("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/{$i}", [
                    'chunk' => $part,
                ])
                ->assertOk()
                ->assertJsonPath('data.chunk_index', $i)
                ->assertJsonPath('data.received_bytes', strlen($slice));
        }

        // Re-uploading the same chunk is idempotent
        $firstSlice = substr($largePng, 0, $init['chunk_size']);
        $this->actingAs($staff, 'sanctum')
            ->post("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/0", [
                'chunk' => UploadedFile::fake()->createWithContent('retry.bin', $firstSlice),
            ])
            ->assertOk();

        $complete = $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$uploadId}/complete", [
                'alt_text' => 'Galeri Besar',
            ]);

        $complete->assertCreated()
            ->assertJsonPath('data.original_name', 'large-photo.png')
            ->assertJsonPath('data.disk', 'public')
            ->assertJsonPath('data.size', $totalSize);

        $mediaId = $complete->json('data.id');
        $media = MediaFile::findOrFail($mediaId);
        Storage::disk('public')->assertExists($media->path);
        $this->assertFalse(Storage::disk('local')->exists("chunked-uploads/{$uploadId}"));

        // Usable directly as media_file_id in gallery store
        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/gallery', [
                'title' => 'Item dari Chunked Upload',
                'media_type' => 'image',
                'media_file_id' => $mediaId,
                'is_active' => true,
            ])
            ->assertCreated();
    }

    public function test_chunked_pdf_upload_is_routed_to_private_local_disk(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $pdfBytes = "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n";

        $init = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'dokumen.pdf',
                'size' => strlen($pdfBytes),
                'context' => 'library',
            ])
            ->assertCreated()
            ->json('data');

        $uploadId = $init['upload_id'];
        $this->actingAs($staff, 'sanctum')
            ->post("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/0", [
                'chunk' => UploadedFile::fake()->createWithContent('part-0.bin', $pdfBytes),
            ])
            ->assertOk();

        $complete = $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$uploadId}/complete")
            ->assertCreated()
            ->assertJsonPath('data.disk', 'local');

        $media = MediaFile::findOrFail($complete->json('data.id'));
        Storage::disk('local')->assertExists($media->path);
        Storage::disk('public')->assertMissing($media->path);
    }

    public function test_chunked_replace_respects_policy_and_replaces_existing_file(): void
    {
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $otherStaff = User::factory()->create(['role' => 'staff_humas']);

        Storage::disk('public')->put('media/orig.png', 'old-bytes');
        $media = MediaFile::factory()->create([
            'original_name' => 'orig.png',
            'mime_type' => 'image/png',
            'disk' => 'public',
            'path' => 'media/orig.png',
            'alt_text' => 'Tetap Ada',
            'uploaded_by' => $owner->id,
        ]);

        $newPng = base64_decode(self::PNG_1PX, true);
        $this->assertIsString($newPng);

        // Unauthorized staff cannot init replace on another user's file
        $this->actingAs($otherStaff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'replacement.png',
                'size' => strlen($newPng),
                'context' => 'replace',
                'replace_media_file_id' => $media->id,
            ])
            ->assertStatus(403);

        $init = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'replacement.png',
                'size' => strlen($newPng),
                'context' => 'replace',
                'replace_media_file_id' => $media->id,
            ])
            ->assertCreated()
            ->json('data');

        $uploadId = $init['upload_id'];

        $this->actingAs($owner, 'sanctum')
            ->post("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/0", [
                'chunk' => UploadedFile::fake()->createWithContent('part-0.bin', $newPng),
            ])
            ->assertOk();

        $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$uploadId}/complete", [
                'keep_metadata' => true,
            ])
            ->assertOk()
            ->assertJsonPath('message', 'File replaced')
            ->assertJsonPath('file.alt_text', 'Tetap Ada')
            ->assertJsonPath('file.size', strlen($newPng));

        Storage::disk('public')->assertMissing('media/orig.png');
        Storage::disk('public')->assertExists($media->fresh()->path);
    }

    public function test_spoofed_php_payload_fails_magic_mime_check_and_cleans_up_staging(): void
    {
        $admin = User::factory()->admin()->create();
        $payload = '<?php echo "evil"; ?>';

        $init = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'fake-video.mp4',
                'size' => strlen($payload),
                'context' => 'gallery',
            ])
            ->assertCreated()
            ->json('data');

        $uploadId = $init['upload_id'];

        $this->actingAs($admin, 'sanctum')
            ->post("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/0", [
                'chunk' => UploadedFile::fake()->createWithContent('part-0.bin', $payload),
            ])
            ->assertOk();

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$uploadId}/complete")
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');

        $this->assertFalse(Storage::disk('local')->exists("chunked-uploads/{$uploadId}"));
    }

    public function test_cross_user_isolation_wrong_chunk_size_missing_chunk_and_abort(): void
    {
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $intruder = User::factory()->create(['role' => 'staff_humas']);
        $chunkSize = app(ChunkedUploadService::class)->resolveChunkSize();
        $totalSize = $chunkSize + 100;

        $init = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'two-parts.png',
                'size' => $totalSize,
                'context' => 'library',
            ])
            ->assertCreated()
            ->json('data');

        $uploadId = $init['upload_id'];

        // Wrong user gets 404 everywhere
        $this->actingAs($intruder, 'sanctum')
            ->post("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/0", [
                'chunk' => UploadedFile::fake()->createWithContent('p.bin', 'abc'),
            ])
            ->assertNotFound();

        $this->actingAs($intruder, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$uploadId}/complete")
            ->assertNotFound();

        $this->actingAs($intruder, 'sanctum')
            ->deleteJson("/api/v1/admin/media-files/uploads/{$uploadId}")
            ->assertNotFound();

        // Wrong chunk byte length rejected (422)
        $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/0", [
                'chunk' => UploadedFile::fake()->createWithContent('short.bin', 'too-short'),
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('chunk');

        // Upload only chunk 1 (missing chunk 0), complete must fail (422) and preserve staging
        $this->actingAs($owner, 'sanctum')
            ->post("/api/v1/admin/media-files/uploads/{$uploadId}/chunks/1", [
                'chunk' => UploadedFile::fake()->createWithContent('part1.bin', str_repeat('x', 100)),
            ])
            ->assertOk();

        $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$uploadId}/complete")
            ->assertStatus(422)
            ->assertJsonValidationErrors('chunks');

        $this->assertTrue(Storage::disk('local')->exists("chunked-uploads/{$uploadId}/meta.json"));

        // Abort deletes staging dir cleanly
        $this->actingAs($owner, 'sanctum')
            ->deleteJson("/api/v1/admin/media-files/uploads/{$uploadId}")
            ->assertNoContent();

        $this->assertFalse(Storage::disk('local')->exists("chunked-uploads/{$uploadId}"));
    }

    public function test_cleanup_command_purges_only_expired_sessions(): void
    {
        $admin = User::factory()->admin()->create();

        $active = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'active.png',
                'size' => 100,
                'context' => 'library',
            ])
            ->assertCreated()
            ->json('data.upload_id');

        $expired = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'expired.png',
                'size' => 100,
                'context' => 'library',
            ])
            ->assertCreated()
            ->json('data.upload_id');

        $expiredMetaPath = "chunked-uploads/{$expired}/meta.json";
        $meta = json_decode((string) Storage::disk('local')->get($expiredMetaPath), true);
        $meta['expires_at'] = now()->subMinute()->toIso8601String();
        Storage::disk('local')->put($expiredMetaPath, json_encode($meta, JSON_THROW_ON_ERROR));

        $this->artisan('media:cleanup-chunked-uploads')
            ->assertExitCode(0);

        $this->assertTrue(Storage::disk('local')->exists("chunked-uploads/{$active}"));
        $this->assertFalse(Storage::disk('local')->exists("chunked-uploads/{$expired}"));
    }

    public function test_expired_session_returns_410_and_active_session_cap_is_enforced(): void
    {
        $admin = User::factory()->admin()->create();
        $sessionIds = [];

        for ($i = 0; $i < ChunkedUploadService::MAX_ACTIVE_SESSIONS_PER_USER; $i++) {
            $sessionIds[] = $this->actingAs($admin, 'sanctum')
                ->postJson('/api/v1/admin/media-files/uploads', [
                    'filename' => "file-{$i}.png",
                    'size' => 100,
                    'context' => 'library',
                ])
                ->assertCreated()
                ->json('data.upload_id');
        }

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/uploads', [
                'filename' => 'overflow.png',
                'size' => 100,
                'context' => 'library',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('filename');

        // Mark the first session expired and verify storeChunk returns 410 while init purges it.
        $expiredMetaPath = "chunked-uploads/{$sessionIds[0]}/meta.json";
        $meta = json_decode((string) Storage::disk('local')->get($expiredMetaPath), true);
        $meta['expires_at'] = now()->subSecond()->toIso8601String();
        Storage::disk('local')->put($expiredMetaPath, json_encode($meta, JSON_THROW_ON_ERROR));

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/uploads/{$sessionIds[0]}/chunks/0", [
                'chunk' => UploadedFile::fake()->createWithContent('p.bin', str_repeat('a', 100)),
            ])
            ->assertStatus(410);
    }

    public function test_resolve_chunk_size_adapts_to_php_ini_bounds(): void
    {
        $service = app(ChunkedUploadService::class);

        $this->assertSame(1572864, $service->resolveChunkSize('2M', '8M'));
        $this->assertSame(AllowedUploads::DEFAULT_CHUNK_BYTES, $service->resolveChunkSize('128M', '128M'));
        $this->assertSame(AllowedUploads::DEFAULT_CHUNK_BYTES, $service->resolveChunkSize('-1', '0'));
        $this->assertSame(AllowedUploads::DEFAULT_CHUNK_BYTES, $service->resolveChunkSize('64M', '8M'));
        $this->assertSame(AllowedUploads::MIN_CHUNK_BYTES, $service->resolveChunkSize('512K', '8M'));
    }

    public function test_direct_gallery_and_library_endpoints_allow_60mb_and_reject_over_100mb(): void
    {
        $admin = User::factory()->admin()->create();
        $pngHeader = base64_decode(self::PNG_1PX, true);
        $this->assertIsString($pngHeader);

        // UploadedFile::fake()->create() sets fake size in KB for Laravel validator while keeping MIME image/jpeg via image()/create
        $okLibrary = UploadedFile::fake()->image('ok-60mb.jpg')->size(60000);
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files', ['file' => $okLibrary])
            ->assertCreated();

        $tooBigLibrary = UploadedFile::fake()->image('huge.jpg')->size(102401);
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files', ['file' => $tooBigLibrary])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');

        $okGallery = UploadedFile::fake()->image('ok-gallery-60mb.png')->size(60000);
        $galleryCreated = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/gallery', [
                'title' => 'Gallery 60MB',
                'media_type' => 'image',
                'is_active' => true,
                'file' => $okGallery,
            ])
            ->assertCreated();

        $galleryId = $galleryCreated->json('id');

        $tooBigGallery = UploadedFile::fake()->image('too-big.png')->size(102401);
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/gallery', [
                'title' => 'Too Big',
                'media_type' => 'image',
                'is_active' => true,
                'file' => $tooBigGallery,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');

        // Gallery update accepts 60MB and rejects >100MB
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/gallery/{$galleryId}", [
                'file' => UploadedFile::fake()->image('update-60mb.png')->size(60000),
            ])
            ->assertOk();

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/gallery/{$galleryId}", [
                'file' => UploadedFile::fake()->image('update-too-big.png')->size(102401),
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');

        // Gallery batch accepts 60MB file and rejects >100MB
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/gallery/batch', [
                'title' => 'Batch 60MB',
                'is_active' => true,
                'files' => [UploadedFile::fake()->image('batch-60mb.png')->size(60000)],
            ])
            ->assertCreated();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/gallery/batch', [
                'title' => 'Batch Oversize',
                'is_active' => true,
                'files' => [UploadedFile::fake()->image('batch-too-big.png')->size(102401)],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('files.0');
    }
}
