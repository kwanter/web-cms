<?php

namespace Tests\Unit;

use App\Models\Collection;
use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MediaFileMetadataTest extends TestCase
{
    use RefreshDatabase;

    public function test_media_file_has_metadata_fields(): void
    {
        $user = User::factory()->create();
        $mediaFile = MediaFile::factory()->create([
            'alt_text' => 'Test alt text',
            'description' => 'Test description',
            'is_favorite' => true,
            'uploaded_by' => $user->id,
        ]);

        $this->assertEquals('Test alt text', $mediaFile->alt_text);
        $this->assertEquals('Test description', $mediaFile->description);
        $this->assertTrue($mediaFile->is_favorite);
    }

    public function test_media_file_can_be_soft_deleted(): void
    {
        $mediaFile = MediaFile::factory()->create();

        $mediaFile->delete();

        $this->assertSoftDeleted('media_files', [
            'id' => $mediaFile->id,
        ]);

        // Verify it's in trash but not gone
        $trashed = MediaFile::withTrashed()->find($mediaFile->id);
        $this->assertNotNull($trashed);
        $this->assertNotNull($trashed->deleted_at);
    }

    public function test_media_file_collections_relationship(): void
    {
        $user = User::factory()->create();
        $collection = Collection::factory()->create(['created_by' => $user->id]);
        $mediaFile = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $mediaFile->collections()->attach($collection->id, [
            'sort_order' => 1,
            'added_at' => now(),
        ]);

        $this->assertCount(1, $mediaFile->collections);
        $this->assertEquals($collection->id, $mediaFile->collections->first()->id);
        $this->assertEquals(1, $mediaFile->collections->first()->pivot->sort_order);
    }

    public function test_scope_favorites_filters_favorite_files(): void
    {
        $user = User::factory()->create();
        MediaFile::factory()->create(['uploaded_by' => $user->id, 'is_favorite' => false]);
        MediaFile::factory()->create(['uploaded_by' => $user->id, 'is_favorite' => true]);

        $favorites = MediaFile::favorites()->get();

        $this->assertCount(1, $favorites);
        $this->assertTrue($favorites->first()->is_favorite);
    }

    public function test_scope_trashed_filters_soft_deleted_files(): void
    {
        $user = User::factory()->create();
        $activeFile = MediaFile::factory()->create(['uploaded_by' => $user->id]);
        $deletedFile = MediaFile::factory()->create(['uploaded_by' => $user->id]);
        $deletedFile->delete();

        $trashed = MediaFile::onlyTrashed()->get();

        $this->assertCount(1, $trashed);
        $this->assertEquals($deletedFile->id, $trashed->first()->id);
        $this->assertNotNull($trashed->first()->deleted_at);
    }
}
