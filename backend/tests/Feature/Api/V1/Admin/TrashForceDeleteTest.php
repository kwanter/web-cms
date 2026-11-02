<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Selective permanent delete of trashed media files: the CMS Sampah page's
 * Hapus Permanen action. Previously the grid called bulkRestoreMediaFiles([])
 * so no delete request ever reached the backend.
 */
class TrashForceDeleteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    private function adminIt(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    /** Trashed media row with real (faked) bytes and a 30-day expiry. */
    private function trashedMedia(User $uploader): MediaFile
    {
        $file = MediaFile::factory()->create([
            'uploaded_by' => $uploader->id,
            'disk' => 'public',
            'path' => 'media/trash-'.uniqid().'.mp4',
            'mime_type' => 'video/mp4',
        ]);
        Storage::disk('public')->put($file->path, 'trashed bytes');

        // Expiry must be written before delete(); afterwards the soft-delete
        // scope hides the row and save() no-ops.
        $file->trash_expires_at = now()->addDays(30);
        $file->save();
        $file->delete();

        return $file;
    }

    public function test_media_force_delete_removes_row_and_stored_bytes(): void
    {
        $admin = $this->adminIt();
        $file = $this->trashedMedia($admin);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-force-delete', ['ids' => [$file->id]])
            ->assertOk()
            ->assertExactJson(['deleted' => 1, 'protected' => []]);

        $this->assertNull(MediaFile::withTrashed()->find($file->id));
        Storage::disk('public')->assertMissing($file->path);
    }

    public function test_media_force_delete_keeps_a_referenced_file_and_reports_it(): void
    {
        $admin = $this->adminIt();
        $file = $this->trashedMedia($admin);
        Post::factory()->create(['media_items' => [['id' => $file->id]]]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-force-delete', ['ids' => [$file->id]])
            ->assertOk()
            ->assertJsonPath('deleted', 0)
            ->assertJsonPath('protected.0', $file->id);

        $persisted = MediaFile::withTrashed()->find($file->id);
        $this->assertNotNull($persisted);
        $this->assertTrue($persisted->trashed());
        Storage::disk('public')->assertExists($file->path);
    }

    public function test_media_force_delete_ignores_live_rows(): void
    {
        $admin = $this->adminIt();
        $file = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'media/live-'.uniqid().'.mp4',
        ]);
        Storage::disk('public')->put($file->path, 'live bytes');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-force-delete', ['ids' => [$file->id]])
            ->assertOk()
            ->assertJsonPath('deleted', 0);

        $this->assertNotNull(MediaFile::find($file->id));
        Storage::disk('public')->assertExists($file->path);
    }

    public function test_media_force_delete_reaps_rows_with_a_null_expiry(): void
    {
        $admin = $this->adminIt();
        $file = $this->trashedMedia($admin);
        MediaFile::onlyTrashed()->whereKey($file->id)->update(['trash_expires_at' => null]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-force-delete', ['ids' => [$file->id]])
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        $this->assertNull(MediaFile::withTrashed()->find($file->id));
        Storage::disk('public')->assertMissing($file->path);
    }

    public function test_media_force_delete_is_forbidden_for_staff_humas(): void
    {
        $admin = $this->adminIt();
        $file = $this->trashedMedia($admin);
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-force-delete', ['ids' => [$file->id]])
            ->assertForbidden();

        $this->assertNotNull(MediaFile::withTrashed()->find($file->id));
        Storage::disk('public')->assertExists($file->path);
    }
}
