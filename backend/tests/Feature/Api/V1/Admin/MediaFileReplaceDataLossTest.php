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
}
