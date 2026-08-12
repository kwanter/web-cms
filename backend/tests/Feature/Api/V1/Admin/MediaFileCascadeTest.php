<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MediaFileCascadeTest extends TestCase
{
    use RefreshDatabase;

    public function test_soft_delete_cascades_soft_delete_to_gallery_items(): void
    {
        $mediaFile = MediaFile::factory()->create();
        $galleryItem = GalleryItem::create([
            'title' => 'Linked Item',
            'media_type' => 'image',
            'is_active' => true,
            'media_file_id' => $mediaFile->id,
        ]);

        $mediaFile->delete();

        // Gallery item should be soft-deleted (has deleted_at), not force-deleted
        $this->assertSoftDeleted('gallery_items', ['id' => $galleryItem->id]);
        $this->assertDatabaseHas('gallery_items', ['id' => $galleryItem->id]);
    }

    public function test_force_delete_cascades_force_delete_to_gallery_items(): void
    {
        $mediaFile = MediaFile::factory()->create();
        $galleryItem = GalleryItem::create([
            'title' => 'Linked Item',
            'media_type' => 'image',
            'is_active' => true,
            'media_file_id' => $mediaFile->id,
        ]);

        $mediaFile->forceDelete();

        // Gallery item should be permanently gone
        $this->assertDatabaseMissing('gallery_items', ['id' => $galleryItem->id]);
    }

    public function test_restore_restores_soft_deleted_gallery_items(): void
    {
        $mediaFile = MediaFile::factory()->create();
        $galleryItem = GalleryItem::create([
            'title' => 'Linked Item',
            'media_type' => 'image',
            'is_active' => true,
            'media_file_id' => $mediaFile->id,
        ]);

        $mediaFile->delete();
        $mediaFile->restore();

        $this->assertDatabaseHas('gallery_items', [
            'id' => $galleryItem->id,
            'deleted_at' => null,
        ]);
    }
}
