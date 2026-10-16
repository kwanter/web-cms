<?php

namespace Tests\Unit\Services\Media;

use App\Services\Media\Actions\GalleryThumbnailStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GalleryThumbnailStorageTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_stores_uploaded_poster_under_managed_prefix(): void
    {
        $storage = new GalleryThumbnailStorage;

        $path = $storage->store(UploadedFile::fake()->image('poster.jpg'));

        $this->assertStringStartsWith('gallery/thumbnails/', $path);
        Storage::disk('public')->assertExists($path);
    }

    public function test_delete_managed_removes_generated_poster(): void
    {
        $storage = new GalleryThumbnailStorage;
        $path = $storage->store(UploadedFile::fake()->image('poster.jpg'));

        $storage->deleteManaged($path);

        Storage::disk('public')->assertMissing($path);
    }

    public function test_delete_managed_preserves_legacy_path_outside_prefix(): void
    {
        Storage::disk('public')->put('uploads/manual.jpg', 'legacy bytes');

        (new GalleryThumbnailStorage)->deleteManaged('uploads/manual.jpg');

        Storage::disk('public')->assertExists('uploads/manual.jpg');
    }
}
