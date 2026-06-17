<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Regression coverage for FormRequest wiring in MediaFileController.
 *
 * Background: the controller had dedicated FormRequest classes but used
 * inline $request->validate() in 6 write methods, drifting away from the
 * FormRequest rules. Two cases were security-relevant:
 *
 *   1. rename: inline lacked the not_regex path-separator guard that
 *      RenameMediaFileRequest enforces (blocks ../ and \/ in filenames).
 *   2. replace: inline lacked the max:102400 size cap (100MB) that
 *      ReplaceMediaFileRequest enforces (unbounded upload DoS).
 *
 * These tests confirm the FormRequest rules now run on the wired methods.
 */
class MediaFileFormRequestWiringTest extends TestCase
{
    use RefreshDatabase;

    public function test_rename_rejects_path_separators_in_filename(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create(['role' => 'admin_it']);

        $file = MediaFile::factory()->create([
            'original_name' => 'doc.pdf',
            'uploaded_by' => $admin->id,
        ]);

        // Filename containing a path separator must be rejected (422).
        $response = $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/media-files/{$file->id}/rename", [
                'filename' => '../evil.pdf',
            ]);

        $response->assertStatus(422);
        $this->assertSame('doc.pdf', $file->fresh()->original_name);
    }

    public function test_rename_accepts_clean_filename(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create(['role' => 'admin_it']);

        $file = MediaFile::factory()->create([
            'original_name' => 'doc.pdf',
            'uploaded_by' => $admin->id,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/media-files/{$file->id}/rename", [
                'filename' => 'renamed-clean',
            ]);

        $response->assertSuccessful();
    }

    public function test_replace_rejects_file_over_size_cap(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create(['role' => 'admin_it']);

        $file = MediaFile::factory()->create([
            'original_name' => 'img.jpg',
            'mime_type' => 'image/jpeg',
            'disk' => 'public',
            'path' => 'media/existing.jpg',
            'uploaded_by' => $admin->id,
        ]);
        Storage::disk('public')->put('media/existing.jpg', 'placeholder');

        // Build a fake upload and lie about its size via postFile payload.
        // The mimes validator runs before size, so use a real jpg stub.
        $upload = UploadedFile::fake()->create('big.jpg', 200000); // ~200MB

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$file->id}/replace", [
                'file' => $upload,
            ]);

        $response->assertStatus(422);
    }
}
