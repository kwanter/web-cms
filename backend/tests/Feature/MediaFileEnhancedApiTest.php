<?php

namespace Tests\Feature;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MediaFileEnhancedApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_can_update_file_metadata(): void
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $this->actingAs($user);

        $response = $this->patchJson("/api/v1/admin/media-files/{$file->id}", [
            'alt_text' => 'New alt text',
            'description' => 'New description',
            'is_favorite' => true,
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('media_files', [
            'id' => $file->id,
            'alt_text' => 'New alt text',
            'description' => 'New description',
            'is_favorite' => true,
        ]);
    }

    public function test_can_move_file_to_trash(): void
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $this->actingAs($user);

        $response = $this->postJson("/api/v1/admin/media-files/{$file->id}/trash");

        $response->assertStatus(200);

        $this->assertNotNull($file->fresh()->deleted_at);
    }

    public function test_can_restore_file_from_trash(): void
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);
        Storage::disk($file->disk)->put($file->path, 'restorable bytes');
        $file->delete();

        $this->actingAs($user);

        $response = $this->postJson("/api/v1/admin/media-files/{$file->id}/restore");

        $response->assertStatus(200);

        $this->assertNull($file->fresh()->deleted_at);
    }

    public function test_trashing_file_soft_deletes_linked_gallery_items(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $file = MediaFile::factory()->create(['uploaded_by' => $admin->id]);
        $item = GalleryItem::factory()->create([
            'media_type' => 'image',
            'media_file_id' => $file->id,
        ]);

        $this->actingAs($admin);

        $this->postJson("/api/v1/admin/media-files/{$file->id}/trash")
            ->assertStatus(200);

        $this->assertNotNull($file->fresh()->deleted_at);
        $this->assertNotNull($file->fresh()->trash_expires_at);
        $this->assertNotNull(
            $item->fresh()->deleted_at,
            'trash() must cascade the soft delete to linked gallery items (destroy() parity).',
        );
    }

    public function test_restoring_file_restores_linked_gallery_items(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $file = MediaFile::factory()->create(['uploaded_by' => $admin->id]);
        Storage::disk($file->disk)->put($file->path, 'restorable gallery bytes');
        $item = GalleryItem::factory()->create([
            'media_type' => 'image',
            'media_file_id' => $file->id,
        ]);

        $this->actingAs($admin);

        $this->postJson("/api/v1/admin/media-files/{$file->id}/trash")->assertStatus(200);
        $this->assertNotNull($item->fresh()->deleted_at);

        $this->postJson("/api/v1/admin/media-files/{$file->id}/restore")->assertStatus(200);

        $this->assertNull($file->fresh()->deleted_at);
        $this->assertNull($item->fresh()->deleted_at);
    }
}
