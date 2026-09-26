<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Authorization boundary for media bulk operations (audit F4/F6).
 *
 * bulkFavorite, bulkTrash, and bulkDownload must enforce the same
 * owner-or-admin_it boundary as single-file update, applied per file.
 * bulkDelete must check `delete` per file (not `restore`).
 *
 * Single-file download() is intentionally broader (open to any authenticated
 * admin user) — that behavior is preserved and documented in
 * MediaFileController::download(). The test below asserts that distinction so
 * future maintainers do not infer the bulk-export boundary applies globally.
 */
class MediaFileBulkAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private function makeFile(User $owner): MediaFile
    {
        $upload = UploadedFile::fake()->image('pic.jpg')->store('media/test', 'public');

        return MediaFile::query()->create([
            'filename' => 'pic.jpg',
            'original_name' => 'pic.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 1,
            'disk' => 'public',
            'path' => $upload,
            'uploaded_by' => $owner->id,
        ]);
    }

    public function test_staff_humas_cannot_bulk_download_another_users_media(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $other = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($other, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-download', ['ids' => [$file->id]]);

        $response->assertStatus(403);
        $response->assertJson(['message' => 'No selected files may be downloaded by this account.']);
    }

    public function test_staff_humas_can_bulk_download_their_own_media(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-download', ['ids' => [$file->id]]);

        $response->assertSuccessful();
        $this->assertStringContainsString('application/zip', $response->headers->get('Content-Type', ''));
    }

    public function test_admin_it_can_bulk_download_any_users_media(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $admin = User::factory()->create(['role' => 'admin_it']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-download', ['ids' => [$file->id]]);

        $response->assertSuccessful();
    }

    public function test_owner_can_bulk_download_a_private_pdf_from_the_local_disk(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $path = 'media/private/bulk-report.pdf';
        Storage::disk('local')->put($path, '%PDF-1.7 private bulk bytes');

        $file = MediaFile::query()->create([
            'filename' => 'bulk-report.pdf',
            'original_name' => 'bulk-report.pdf',
            'mime_type' => 'application/pdf',
            'size' => 28,
            'disk' => 'local',
            'path' => $path,
            'uploaded_by' => $owner->id,
        ]);

        $response = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-download', ['ids' => [$file->id]]);

        $response->assertSuccessful();
        $this->assertStringContainsString('application/zip', (string) $response->headers->get('Content-Type'));
        Storage::disk('local')->assertExists($path);
        Storage::disk('public')->assertMissing($path);
    }

    public function test_staff_humas_cannot_bulk_favorite_another_users_media(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $other = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($other, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-favorite', [
                'ids' => [$file->id],
                'is_favorite' => true,
            ]);

        $response->assertStatus(403);
        $this->assertFalse((bool) $file->fresh()->is_favorite);
    }

    public function test_staff_humas_can_bulk_favorite_their_own_media(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-favorite', [
                'ids' => [$file->id],
                'is_favorite' => true,
            ]);

        $response->assertSuccessful();
        $this->assertTrue((bool) $file->fresh()->is_favorite);
    }

    public function test_staff_humas_cannot_bulk_trash_another_users_media(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $other = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($other, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-trash', ['ids' => [$file->id]]);

        $response->assertStatus(403);
        $this->assertNull($file->fresh()->deleted_at);
    }

    public function test_staff_humas_can_bulk_trash_their_own_media(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-trash', ['ids' => [$file->id]]);

        $response->assertSuccessful();
        $this->assertNotNull($file->fresh()->deleted_at);
    }

    public function test_bulk_favorites_only_authorized_subset_and_leaves_others_untouched(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $other = User::factory()->create(['role' => 'staff_humas']);
        $mine = $this->makeFile($owner);
        $theirs = $this->makeFile($other);

        // Mixed batch: one owned, one not. Only the owned file may change.
        $response = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-favorite', [
                'ids' => [$mine->id, $theirs->id],
                'is_favorite' => true,
            ]);

        $response->assertSuccessful();
        $response->assertJson(['updated' => 1]);
        $this->assertTrue((bool) $mine->fresh()->is_favorite);
        $this->assertFalse((bool) $theirs->fresh()->is_favorite);
    }

    public function test_bulk_delete_uses_delete_check_not_restore(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        // bulk-delete is admin_it-only at the route layer. As admin_it it
        // succeeds and hard-deletes; this exercises the per-file `delete`
        // gate (previously a `restore` typo). A non-admin would be blocked by
        // the route middleware before reaching the controller.
        $admin = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-delete', ['ids' => [$file->id]]);

        $response->assertSuccessful();
        $this->assertNull(MediaFile::query()->find($file->id));
    }

    public function test_single_file_download_remains_open_to_any_admin_user_unlike_bulk(): void
    {
        // Regression guard: single-file download() is intentionally broader
        // than bulkDownload. A staff_humas user may download another user's
        // single file even though bulk export is denied. If this test breaks,
        // the single-file behavior was narrowed — confirm that was an
        // intentional, separately approved change before updating it.
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $other = User::factory()->create(['role' => 'staff_humas']);
        $file = $this->makeFile($owner);

        $response = $this->actingAs($other, 'sanctum')
            ->getJson("/api/v1/admin/media-files/{$file->id}/download");

        $response->assertSuccessful();
    }
}
