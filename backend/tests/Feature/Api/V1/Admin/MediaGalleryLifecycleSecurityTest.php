<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\User;
use App\Services\Media\MediaFileService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MediaGalleryLifecycleSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_staff_humas_cannot_trash_or_bulk_trash_media_linked_to_gallery_items(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $mediaSingle = MediaFile::factory()->create([
            'uploaded_by' => $staff->id,
            'disk' => 'public',
            'path' => 'media/single-gallery.jpg',
        ]);
        $mediaBulk = MediaFile::factory()->create([
            'uploaded_by' => $staff->id,
            'disk' => 'public',
            'path' => 'media/bulk-gallery.jpg',
        ]);
        Storage::disk('public')->put($mediaSingle->path, 'img1');
        Storage::disk('public')->put($mediaBulk->path, 'img2');

        $gallerySingle = GalleryItem::factory()->create(['media_file_id' => $mediaSingle->id]);
        $galleryBulk = GalleryItem::factory()->create(['media_file_id' => $mediaBulk->id]);

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$mediaSingle->id}/trash")
            ->assertForbidden();

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-trash', ['ids' => [$mediaBulk->id]])
            ->assertForbidden();

        $this->assertNull($mediaSingle->fresh()->deleted_at);
        $this->assertNull($mediaBulk->fresh()->deleted_at);
        $this->assertNull($gallerySingle->fresh()->deleted_at);
        $this->assertNull($galleryBulk->fresh()->deleted_at);
    }

    public function test_restore_and_bulk_restore_refuse_media_whose_physical_file_is_missing(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $mediaSingle = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'media/destroy-single.jpg',
        ]);
        $mediaBulk = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'media/destroy-bulk.jpg',
        ]);
        Storage::disk('public')->put($mediaSingle->path, 'bytes-1');
        Storage::disk('public')->put($mediaBulk->path, 'bytes-2');

        $gallery = GalleryItem::factory()->create(['media_file_id' => $mediaSingle->id]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/media-files/{$mediaSingle->id}")
            ->assertNoContent();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-delete', ['ids' => [$mediaBulk->id]])
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        Storage::disk('public')->assertMissing($mediaSingle->path);
        Storage::disk('public')->assertMissing($mediaBulk->path);

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$mediaSingle->id}/restore")
            ->assertStatus(422);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-restore', ['ids' => [$mediaBulk->id]])
            ->assertOk()
            ->assertJsonPath('restored', 0);

        $this->assertTrue(MediaFile::withTrashed()->findOrFail($mediaSingle->id)->trashed());
        $this->assertTrue(MediaFile::withTrashed()->findOrFail($mediaBulk->id)->trashed());
        $this->assertTrue(GalleryItem::withTrashed()->findOrFail($gallery->id)->trashed());
    }

    public function test_force_delete_trashed_protects_media_referenced_by_live_gallery_item(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $media = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'media/live-gallery-purge.jpg',
        ]);
        Storage::disk('public')->put($media->path, 'keep-bytes');

        $gallery = GalleryItem::factory()->create(['media_file_id' => $media->id]);
        app(MediaFileService::class)->bulkTrash(collect([$media]));
        $gallery->restore();

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-force-delete', ['ids' => [$media->id]]);

        $response->assertOk()
            ->assertJsonPath('deleted', 0)
            ->assertJsonPath('protected.0', $media->id);

        $this->assertNotNull(MediaFile::withTrashed()->find($media->id));
        $this->assertNotNull(GalleryItem::find($gallery->id));
        Storage::disk('public')->assertExists($media->path);
    }
}
