<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Regression coverage for MediaFileController::replace().
 *
 * Background: the original file was deleted from storage BEFORE the DB
 * update ran. If the DB write threw, the file was gone forever but the
 * record still pointed at it. Fix wraps both in DB::transaction and
 * deletes the old file only after the update commits.
 * See coding-quality-fallow/references/laravel-review-anti-slop-bugs.md
 * pattern #2.
 */
class MediaFileReplaceDataLossTest extends TestCase
{
    use RefreshDatabase;

    private const PDF_BYTES = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Size 1 /Root 1 0 R >>\n%%EOF";

    public function test_original_file_survives_when_db_update_fails(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create(['role' => 'admin_it']);

        $originalUpload = UploadedFile::fake()->image('original.jpg')->store('media/2026/01', 'public');

        $media = MediaFile::query()->create([
            'filename' => 'original.jpg',
            'original_name' => 'original.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 1000,
            'disk' => 'public',
            'path' => $originalUpload,
            'uploaded_by' => $admin->id,
            'alt_text' => 'original',
        ]);

        $this->assertTrue(Storage::disk('public')->exists($originalUpload));

        // Force the next update() on this model to throw, simulating a
        // transient DB failure (deadlock, lost connection). The original
        // file must survive.
        MediaFile::updating(function (MediaFile $m) use ($media): bool {
            if ($m->is($media)) {
                throw new \RuntimeException('simulated DB failure during update');
            }

            return true;
        });

        try {
            $this->actingAs($admin, 'sanctum')
                ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                    'file' => UploadedFile::fake()->image('replacement.jpg'),
                    'keep_metadata' => true,
                ]);
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString('simulated DB failure', $e->getMessage());
        }

        // Regression assertion: the original file must still exist on disk.
        // The data-loss bug deleted it before the failed DB write.
        $this->assertTrue(
            Storage::disk('public')->exists($originalUpload),
            'Original file was deleted before the DB update committed (data loss bug).'
        );
    }

    public function test_successful_replace_swaps_file_and_updates_record(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create(['role' => 'admin_it']);

        $originalUpload = UploadedFile::fake()->image('original.jpg')->store('media/2026/01', 'public');

        $media = MediaFile::query()->create([
            'filename' => 'original.jpg',
            'original_name' => 'original.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 1000,
            'disk' => 'public',
            'path' => $originalUpload,
            'uploaded_by' => $admin->id,
            'alt_text' => 'keep this',
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                'file' => UploadedFile::fake()->image('replacement.png'),
                'keep_metadata' => true,
            ]);

        $response->assertSuccessful();

        $fresh = $media->fresh();
        // Old file is gone, record points at a new path, metadata preserved.
        $this->assertFalse(Storage::disk('public')->exists($originalUpload));
        $this->assertNotSame($originalUpload, $fresh->path);
        $this->assertTrue(Storage::disk('public')->exists($fresh->path));
        $this->assertSame('keep this', $fresh->alt_text);
    }

    public function test_replacing_any_file_with_a_pdf_stores_private_bytes_only(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        $admin = User::factory()->admin()->create();

        $publicImage = UploadedFile::fake()->image('original.jpg')->store('media/2026/01', 'public');
        $media = MediaFile::query()->create([
            'filename' => 'original.jpg',
            'original_name' => 'original.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 1000,
            'disk' => 'public',
            'path' => $publicImage,
            'uploaded_by' => $admin->id,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                'file' => UploadedFile::fake()->createWithContent('replacement.pdf', self::PDF_BYTES),
                'keep_metadata' => true,
            ]);

        $response->assertSuccessful();

        $fresh = $media->fresh();
        $this->assertSame('local', $fresh->disk);
        $this->assertSame('application/pdf', $fresh->mime_type);
        $this->assertTrue(Storage::disk('local')->exists($fresh->path));
        $this->assertFalse(Storage::disk('public')->exists($fresh->path));
        $this->assertFalse(Storage::disk('public')->exists($publicImage));

        foreach (Storage::disk('public')->allFiles() as $publicFile) {
            $this->assertStringNotContainsString(
                '%PDF-',
                (string) Storage::disk('public')->get($publicFile),
                "Public disk must never hold PDF bytes, found in {$publicFile}."
            );
        }
    }

    public function test_replacing_a_pdf_with_a_pdf_keeps_both_generations_private(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        $admin = User::factory()->admin()->create();

        $oldPdf = UploadedFile::fake()->createWithContent('original.pdf', self::PDF_BYTES)
            ->store('media/2026/01', 'local');
        $media = MediaFile::query()->create([
            'filename' => 'original.pdf',
            'original_name' => 'original.pdf',
            'mime_type' => 'application/pdf',
            'size' => 1000,
            'disk' => 'local',
            'path' => $oldPdf,
            'uploaded_by' => $admin->id,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                'file' => UploadedFile::fake()->createWithContent('replacement.pdf', self::PDF_BYTES),
                'keep_metadata' => true,
            ]);

        $response->assertSuccessful();

        $fresh = $media->fresh();
        $this->assertSame('local', $fresh->disk);
        $this->assertNotSame($oldPdf, $fresh->path);
        $this->assertTrue(Storage::disk('local')->exists($fresh->path));
        $this->assertFalse(Storage::disk('local')->exists($oldPdf));
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_replacing_a_pdf_with_a_non_pdf_restores_public_delivery(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        $admin = User::factory()->admin()->create();

        $oldPdf = UploadedFile::fake()->createWithContent('original.pdf', self::PDF_BYTES)
            ->store('media/2026/01', 'local');
        $media = MediaFile::query()->create([
            'filename' => 'original.pdf',
            'original_name' => 'original.pdf',
            'mime_type' => 'application/pdf',
            'size' => 1000,
            'disk' => 'local',
            'path' => $oldPdf,
            'uploaded_by' => $admin->id,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                'file' => UploadedFile::fake()->image('replacement.jpg'),
                'keep_metadata' => true,
            ]);

        $response->assertSuccessful();

        $fresh = $media->fresh();
        $this->assertSame('public', $fresh->disk);
        $this->assertTrue(Storage::disk('public')->exists($fresh->path));
        $this->assertFalse(Storage::disk('local')->exists($oldPdf));
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_failed_db_update_during_pdf_to_non_pdf_replace_leaks_nothing(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        $admin = User::factory()->admin()->create();

        $oldPdf = UploadedFile::fake()->createWithContent('original.pdf', self::PDF_BYTES)
            ->store('media/2026/01', 'local');
        $media = MediaFile::query()->create([
            'filename' => 'original.pdf',
            'original_name' => 'original.pdf',
            'mime_type' => 'application/pdf',
            'size' => 1000,
            'disk' => 'local',
            'path' => $oldPdf,
            'uploaded_by' => $admin->id,
        ]);

        MediaFile::updating(function (MediaFile $m) use ($media): bool {
            if ($m->is($media)) {
                throw new \RuntimeException('simulated DB failure during update');
            }

            return true;
        });

        try {
            $this->actingAs($admin, 'sanctum')
                ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                    'file' => UploadedFile::fake()->image('replacement.jpg'),
                    'keep_metadata' => true,
                ]);
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString('simulated DB failure', $e->getMessage());
        }

        // The original private PDF survives and the record still points at it.
        $this->assertTrue(Storage::disk('local')->exists($oldPdf));
        $fresh = $media->fresh();
        $this->assertSame('local', $fresh->disk);
        $this->assertSame($oldPdf, $fresh->path);

        // No replacement file was left behind on either disk.
        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertSame([$oldPdf], Storage::disk('local')->allFiles());
    }

    public function test_failed_db_update_during_image_to_pdf_replace_leaves_no_private_orphan(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->purgeFakeDisks();

        $admin = User::factory()->admin()->create();

        $publicImage = UploadedFile::fake()->image('original.jpg')->store('media/2026/01', 'public');
        $media = MediaFile::query()->create([
            'filename' => 'original.jpg',
            'original_name' => 'original.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 1000,
            'disk' => 'public',
            'path' => $publicImage,
            'uploaded_by' => $admin->id,
        ]);

        MediaFile::updating(function (MediaFile $m) use ($media): bool {
            if ($m->is($media)) {
                throw new \RuntimeException('simulated DB failure during update');
            }

            return true;
        });

        try {
            $this->actingAs($admin, 'sanctum')
                ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                    'file' => UploadedFile::fake()->createWithContent('replacement.pdf', self::PDF_BYTES),
                    'keep_metadata' => true,
                ]);
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString('simulated DB failure', $e->getMessage());
        }

        // The original public image survives and the record still points at it.
        $this->assertTrue(Storage::disk('public')->exists($publicImage));
        $fresh = $media->fresh();
        $this->assertSame('public', $fresh->disk);
        $this->assertSame($publicImage, $fresh->path);

        // The private replacement was cleaned up: no orphaned PDF anywhere.
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame([$publicImage], Storage::disk('public')->allFiles());
    }

    /**
     * The fake disks share fixed roots with other test files, so stray files
     * from earlier suites would defeat the strict emptiness assertions these
     * storage-safety tests rely on. Start every case from empty disks.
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
}
