<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Regression coverage for MediaFileController::bulkDownload() error paths.
 *
 * Background: if ZipArchive::open failed or no physical files existed, the
 * controller still called response()->download() on a missing/empty zip,
 * producing a Symfony 500 or a useless empty archive. Fix returns a clear
 * JSON error for the empty-files and missing-storage cases.
 */
class MediaFileBulkDownloadErrorTest extends TestCase
{
    use RefreshDatabase;

    public function test_returns_404_when_selected_files_are_missing_from_storage(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create(['role' => 'admin_it']);

        // Create a media record whose path does NOT exist on the fake disk.
        $file = MediaFile::query()->create([
            'filename' => 'ghost.jpg',
            'original_name' => 'ghost.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 1,
            'disk' => 'public',
            'path' => 'media/ghost-does-not-exist.jpg',
            'uploaded_by' => $admin->id,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-download', [
                'ids' => [$file->id],
            ]);

        $response->assertStatus(404);
        $response->assertJson(['message' => 'Selected files are missing from storage.']);
    }

    public function test_returns_successful_download_when_files_exist(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create(['role' => 'admin_it']);

        $upload = UploadedFile::fake()->image('real.jpg')->store('media/2026/01', 'public');
        $file = MediaFile::query()->create([
            'filename' => 'real.jpg',
            'original_name' => 'real.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 1,
            'disk' => 'public',
            'path' => $upload,
            'uploaded_by' => $admin->id,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-download', [
                'ids' => [$file->id],
            ]);

        $response->assertSuccessful();
        $this->assertStringContainsString('application/zip', $response->headers->get('Content-Type', ''));
    }
}
