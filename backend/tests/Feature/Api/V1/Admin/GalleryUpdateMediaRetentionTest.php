<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Media referenced by a gallery item is a shared library record, not an
 * attachment owned by the item. Detaching or replacing that reference must
 * never delete the record or its bytes: only the media endpoints may do that,
 * and they enforce the delete/update policy first.
 */
class GalleryUpdateMediaRetentionTest extends TestCase
{
    use RefreshDatabase;

    public function test_detaching_media_keeps_the_record_and_its_bytes(): void
    {
        [$admin, $staff, $media] = $this->sharedSetup();
        $item = $this->galleryItemFor($media);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/admin/gallery/{$item->id}", ['media_file_id' => null])
            ->assertOk();

        $this->assertNull($item->fresh()->media_file_id);
        $this->assertDatabaseHas('media_files', ['id' => $media->id, 'deleted_at' => null]);
        Storage::disk('public')->assertExists($media->path);
        $this->assertSame($admin->id, $media->uploaded_by);
    }

    public function test_replacing_media_keeps_the_displaced_record_and_its_bytes(): void
    {
        [, $staff, $previous] = $this->sharedSetup();
        $replacement = MediaFile::factory()->create([
            'uploaded_by' => $staff->id,
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'path' => 'gallery/audit/replacement.jpg',
        ]);
        Storage::disk('public')->put($replacement->path, 'DUMMY REPLACEMENT BYTES');
        $item = $this->galleryItemFor($previous);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/admin/gallery/{$item->id}", ['media_file_id' => $replacement->id])
            ->assertOk();

        $this->assertSame($replacement->id, $item->fresh()->media_file_id);
        $this->assertDatabaseHas('media_files', ['id' => $previous->id, 'deleted_at' => null]);
        Storage::disk('public')->assertExists($previous->path);
    }

    public function test_staff_still_cannot_delete_media_through_the_media_endpoint(): void
    {
        [, $staff, $media] = $this->sharedSetup();

        $this->actingAs($staff, 'sanctum')
            ->deleteJson("/api/v1/admin/media-files/{$media->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('media_files', ['id' => $media->id, 'deleted_at' => null]);
        Storage::disk('public')->assertExists($media->path);
    }

    /** @return array{0: User, 1: User, 2: MediaFile} */
    private function sharedSetup(): array
    {
        Storage::fake('public');
        $admin = User::factory()->admin()->create();
        $staff = User::factory()->staff()->create();
        $media = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'path' => 'gallery/audit/admin-owned.jpg',
        ]);
        Storage::disk('public')->put($media->path, 'DUMMY ADMIN BYTES');

        return [$admin, $staff, $media];
    }

    private function galleryItemFor(MediaFile $media): GalleryItem
    {
        return GalleryItem::factory()->create([
            'media_type' => 'image',
            'media_file_id' => $media->id,
        ]);
    }
}
