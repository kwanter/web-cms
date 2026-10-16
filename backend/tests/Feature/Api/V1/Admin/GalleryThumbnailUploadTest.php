<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\User;
use App\Services\Media\MediaFileService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

class GalleryThumbnailUploadTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        $this->admin = User::factory()->admin()->create();
    }

    public function test_create_video_gallery_item_persists_uploaded_poster(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
            'title' => 'Video With Poster',
            'media_type' => 'video_upload',
            'is_active' => true,
            'file' => UploadedFile::fake()->create('clip.mp4', 100, 'video/mp4'),
            'thumbnail_file' => UploadedFile::fake()->image('poster.jpg'),
        ]);

        $response->assertCreated();

        $thumbnailPath = $response->json('data.thumbnail_path') ?? $response->json('thumbnail_path');
        $this->assertNotEmpty($thumbnailPath, 'A video created with thumbnail_file must persist thumbnail_path.');
        $this->assertStringStartsWith('gallery/thumbnails/', $thumbnailPath);
        Storage::disk('public')->assertExists($thumbnailPath);
        $this->assertDatabaseHas('gallery_items', [
            'title' => 'Video With Poster',
            'thumbnail_path' => $thumbnailPath,
        ]);
    }

    public function test_create_rejects_non_image_poster_without_storing_a_file(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
            'title' => 'Video With Bad Poster',
            'media_type' => 'video_upload',
            'is_active' => true,
            'file' => UploadedFile::fake()->create('clip.mp4', 100, 'video/mp4'),
            'thumbnail_file' => UploadedFile::fake()->create('poster.pdf', 100, 'application/pdf'),
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('thumbnail_file');
        $this->assertDatabaseCount('gallery_items', 0);
        $this->assertSame([], Storage::disk('public')->allFiles('gallery/thumbnails'));
    }

    public function test_create_rejects_a_poster_larger_than_two_megabytes(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
            'title' => 'Video With Large Poster',
            'media_type' => 'video_upload',
            'is_active' => true,
            'file' => UploadedFile::fake()->create('clip.mp4', 100, 'video/mp4'),
            'thumbnail_file' => UploadedFile::fake()->image('poster.jpg')->size(2049),
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('thumbnail_file');
        $this->assertSame([], Storage::disk('public')->allFiles('gallery/thumbnails'));
    }

    public function test_create_rejects_gif_posters(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
            'title' => 'Video With GIF Poster',
            'media_type' => 'video_upload',
            'is_active' => true,
            'file' => UploadedFile::fake()->create('clip.mp4', 100, 'video/mp4'),
            'thumbnail_file' => UploadedFile::fake()->image('poster.gif')->size(100),
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('thumbnail_file');
        $this->assertSame([], Storage::disk('public')->allFiles('gallery/thumbnails'));
    }

    public function test_create_rejects_gif_mime_disguised_as_jpeg_poster(): void
    {
        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
            'title' => 'Video With Spoofed GIF Poster',
            'media_type' => 'video_upload',
            'is_active' => true,
            'file' => UploadedFile::fake()->create('clip.mp4', 100, 'video/mp4'),
            'thumbnail_file' => UploadedFile::fake()->create('poster.jpg', 1, 'image/gif'),
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('thumbnail_file');
        $this->assertSame([], Storage::disk('public')->allFiles('gallery/thumbnails'));
    }

    public function test_create_persists_selected_public_video_media_with_poster(): void
    {
        $video = MediaFile::factory()->create([
            'mime_type' => 'video/mp4',
            'disk' => 'public',
            'path' => 'media/library-video.mp4',
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
            'title' => 'Library Video With Poster',
            'media_type' => 'video_upload',
            'is_active' => true,
            'media_file_id' => $video->id,
            'thumbnail_file' => UploadedFile::fake()->image('poster.jpg'),
        ]);

        $response->assertCreated();
        $this->assertDatabaseHas('gallery_items', [
            'title' => 'Library Video With Poster',
            'media_file_id' => $video->id,
        ]);
        $galleryItem = GalleryItem::query()->where('title', 'Library Video With Poster')->firstOrFail();
        $this->assertStringStartsWith('gallery/thumbnails/', $galleryItem->thumbnail_path);
    }

    public function test_create_failure_removes_the_newly_stored_poster(): void
    {
        GalleryItem::creating(static function (GalleryItem $item): void {
            if ($item->title === 'Video Create Failure') {
                throw new RuntimeException('Simulated gallery database create failure.');
            }
        });

        $this->withoutExceptionHandling();
        try {
            $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
                'title' => 'Video Create Failure',
                'media_type' => 'video_upload',
                'is_active' => true,
                'file' => UploadedFile::fake()->create('clip.mp4', 100, 'video/mp4'),
                'thumbnail_file' => UploadedFile::fake()->image('poster.jpg'),
            ]);
            $this->fail('The simulated database create failure should propagate.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Simulated gallery database create failure.', $exception->getMessage());
        }

        $this->assertDatabaseCount('gallery_items', 0);
        $this->assertSame([], Storage::disk('public')->allFiles('gallery/thumbnails'));
    }

    public function test_create_rejects_non_public_or_non_media_library_files(): void
    {
        $privateFile = MediaFile::factory()->create([
            'mime_type' => 'video/mp4',
            'disk' => 'local',
        ]);
        $pdfFile = MediaFile::factory()->create([
            'mime_type' => 'application/pdf',
            'disk' => 'public',
        ]);

        foreach ([$privateFile, $pdfFile] as $mediaFile) {
            $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
                'title' => 'Invalid library selection',
                'media_type' => 'video_upload',
                'is_active' => true,
                'media_file_id' => $mediaFile->id,
                'thumbnail_file' => UploadedFile::fake()->image('poster.jpg'),
            ]);

            $response->assertUnprocessable()->assertJsonValidationErrors('media_file_id');
        }
    }

    public function test_update_relinks_a_selected_video_from_the_media_library(): void
    {
        $previousVideo = MediaFile::factory()->create(['mime_type' => 'video/mp4', 'disk' => 'public']);
        $selectedVideo = MediaFile::factory()->create(['mime_type' => 'video/webm', 'disk' => 'public']);
        Storage::disk('public')->put($previousVideo->path, 'shared video bytes');
        $item = GalleryItem::factory()->create([
            'media_type' => 'video_upload',
            'media_file_id' => $previousVideo->id,
        ]);
        GalleryItem::factory()->create([
            'media_type' => 'video_upload',
            'media_file_id' => $previousVideo->id,
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/gallery/{$item->id}", [
            'media_file_id' => $selectedVideo->id,
            'thumbnail_file' => UploadedFile::fake()->image('poster.jpg'),
        ]);

        $response->assertOk();
        $this->assertDatabaseHas('gallery_items', [
            'id' => $item->id,
            'media_file_id' => $selectedVideo->id,
        ]);
        $this->assertStringStartsWith('gallery/thumbnails/', $item->fresh()->thumbnail_path);
        $this->assertDatabaseHas('gallery_items', [
            'media_file_id' => $previousVideo->id,
            'deleted_at' => null,
        ]);
        $this->assertDatabaseHas('media_files', ['id' => $previousVideo->id, 'deleted_at' => null]);
        Storage::disk('public')->assertExists($previousVideo->path);
    }

    public function test_force_deleting_one_shared_gallery_item_preserves_its_live_sibling_file(): void
    {
        $sharedVideo = MediaFile::factory()->create(['mime_type' => 'video/mp4', 'disk' => 'public']);
        Storage::disk('public')->put($sharedVideo->path, 'shared video bytes');
        $item = GalleryItem::factory()->create([
            'media_type' => 'video_upload',
            'media_file_id' => $sharedVideo->id,
        ]);
        $sibling = GalleryItem::factory()->create([
            'media_type' => 'video_upload',
            'media_file_id' => $sharedVideo->id,
        ]);

        $this->actingAs($this->admin, 'sanctum')
            ->deleteJson("/api/v1/admin/gallery/{$item->id}?force=true")
            ->assertNoContent();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertDatabaseHas('gallery_items', ['id' => $sibling->id, 'deleted_at' => null]);
        $this->assertDatabaseHas('media_files', ['id' => $sharedVideo->id, 'deleted_at' => null]);
        Storage::disk('public')->assertExists($sharedVideo->path);
    }

    public function test_create_cannot_alias_an_existing_managed_poster_path(): void
    {
        Storage::disk('public')->put('gallery/thumbnails/another-items-poster.jpg', 'poster bytes');

        $response = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/admin/gallery', [
            'title' => 'Aliased poster',
            'media_type' => 'image',
            'is_active' => true,
            'embed_url' => 'https://example.test/image.jpg',
            'thumbnail_path' => 'gallery/thumbnails/another-items-poster.jpg',
        ]);

        $response->assertUnprocessable()->assertJsonValidationErrors('thumbnail_path');
        $this->assertSame(0, GalleryItem::query()->count());
        Storage::disk('public')->assertExists('gallery/thumbnails/another-items-poster.jpg');
    }

    public function test_update_with_new_poster_replaces_managed_poster(): void
    {
        $this->withinCommittedDatabase(function (): void {
            Storage::disk('public')->put('gallery/thumbnails/old-poster.jpg', 'old poster bytes');
            Storage::disk('public')->put('uploads/manual.jpg', 'legacy bytes');
            $item = GalleryItem::create([
                'title' => 'Video Poster Replace',
                'media_type' => 'video_upload',
                'is_active' => true,
                'thumbnail_path' => 'gallery/thumbnails/old-poster.jpg',
            ]);

            $response = $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/gallery/{$item->id}", [
                'thumbnail_file' => UploadedFile::fake()->image('new-poster.jpg'),
            ]);

            $response->assertOk();

            $newPath = $response->json('data.thumbnail_path') ?? $response->json('thumbnail_path');
            $this->assertNotSame('gallery/thumbnails/old-poster.jpg', $newPath, 'Updating with thumbnail_file must replace thumbnail_path.');
            $this->assertStringStartsWith('gallery/thumbnails/', $newPath);
            Storage::disk('public')->assertExists($newPath);
            Storage::disk('public')->assertMissing('gallery/thumbnails/old-poster.jpg');
            Storage::disk('public')->assertExists('uploads/manual.jpg');
        });
    }

    public function test_replacing_a_legacy_poster_does_not_delete_its_unmanaged_file(): void
    {
        $this->withinCommittedDatabase(function (): void {
            Storage::disk('public')->put('uploads/legacy-poster.jpg', 'legacy poster bytes');
            $item = GalleryItem::create([
                'title' => 'Legacy Poster Replace',
                'media_type' => 'video_upload',
                'is_active' => true,
                'thumbnail_path' => 'uploads/legacy-poster.jpg',
            ]);

            $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/gallery/{$item->id}", [
                'thumbnail_file' => UploadedFile::fake()->image('new-poster.jpg'),
            ])->assertOk();

            Storage::disk('public')->assertExists('uploads/legacy-poster.jpg');
            Storage::disk('public')->assertCount('gallery/thumbnails', 1);
        });
    }

    public function test_failed_update_removes_the_new_poster_and_keeps_the_old_one(): void
    {
        $this->withinCommittedDatabase(function (): void {
            Storage::disk('public')->put('gallery/thumbnails/old-poster.jpg', 'old poster bytes');
            $item = GalleryItem::create([
                'title' => 'Poster Update Failure',
                'media_type' => 'video_upload',
                'is_active' => true,
                'thumbnail_path' => 'gallery/thumbnails/old-poster.jpg',
            ]);

            GalleryItem::updating(static function (GalleryItem $updating): void {
                if ($updating->title === 'Poster Update Failure') {
                    throw new RuntimeException('Simulated gallery database update failure.');
                }
            });

            $this->withoutExceptionHandling();
            try {
                $this->actingAs($this->admin, 'sanctum')->putJson("/api/v1/admin/gallery/{$item->id}", [
                    'thumbnail_file' => UploadedFile::fake()->image('new-poster.jpg'),
                ]);
                $this->fail('The simulated update failure should propagate.');
            } catch (RuntimeException $exception) {
                $this->assertSame('Simulated gallery database update failure.', $exception->getMessage());
            }

            Storage::disk('public')->assertExists('gallery/thumbnails/old-poster.jpg');
            $this->assertSame(
                ['gallery/thumbnails/old-poster.jpg'],
                Storage::disk('public')->allFiles('gallery/thumbnails'),
            );
        });
    }

    public function test_soft_delete_preserves_managed_poster_for_restore(): void
    {
        Storage::disk('public')->put('gallery/thumbnails/keep-poster.jpg', 'keep poster bytes');
        $item = GalleryItem::create([
            'title' => 'Soft Deleted Video',
            'media_type' => 'video_upload',
            'is_active' => true,
            'thumbnail_path' => 'gallery/thumbnails/keep-poster.jpg',
        ]);

        $this->actingAs($this->admin, 'sanctum')
            ->deleteJson("/api/v1/admin/gallery/{$item->id}")
            ->assertOk();

        $this->assertSoftDeleted('gallery_items', ['id' => $item->id]);
        Storage::disk('public')->assertExists('gallery/thumbnails/keep-poster.jpg');

        $this->actingAs($this->admin, 'sanctum')
            ->postJson("/api/v1/admin/gallery/{$item->id}/restore")
            ->assertOk();

        $this->assertDatabaseHas('gallery_items', ['id' => $item->id, 'deleted_at' => null]);
        Storage::disk('public')->assertExists('gallery/thumbnails/keep-poster.jpg');
    }

    public function test_force_delete_removes_managed_poster(): void
    {
        $this->withinCommittedDatabase(function (): void {
            Storage::disk('public')->put('gallery/thumbnails/gone-poster.jpg', 'gone poster bytes');
            $item = GalleryItem::create([
                'title' => 'Force Deleted Video',
                'media_type' => 'video_upload',
                'is_active' => true,
                'thumbnail_path' => 'gallery/thumbnails/gone-poster.jpg',
            ]);

            $this->actingAs($this->admin, 'sanctum')
                ->deleteJson("/api/v1/admin/gallery/{$item->id}?force=true")
                ->assertNoContent();

            Storage::disk('public')->assertMissing('gallery/thumbnails/gone-poster.jpg');
        });
    }

    public function test_force_delete_preserves_a_legacy_thumbnail_path(): void
    {
        $this->withinCommittedDatabase(function (): void {
            Storage::disk('public')->put('uploads/manual.jpg', 'legacy poster bytes');
            $item = GalleryItem::create([
                'title' => 'Legacy Poster Video',
                'media_type' => 'video_upload',
                'is_active' => true,
                'thumbnail_path' => 'uploads/manual.jpg',
            ]);

            $this->actingAs($this->admin, 'sanctum')
                ->deleteJson("/api/v1/admin/gallery/{$item->id}?force=true")
                ->assertNoContent();

            Storage::disk('public')->assertExists('uploads/manual.jpg');
        });
    }

    public function test_empty_trash_removes_managed_posters_after_force_delete(): void
    {
        $this->withinCommittedDatabase(function (): void {
            Storage::disk('public')->put('gallery/thumbnails/trashed-poster.jpg', 'poster bytes');
            $item = GalleryItem::create([
                'title' => 'Expired Poster Video',
                'media_type' => 'video_upload',
                'is_active' => true,
                'thumbnail_path' => 'gallery/thumbnails/trashed-poster.jpg',
            ]);
            $item->moveToTrash();

            app(MediaFileService::class)->purgeGalleryTrash(onlyExpired: false);

            $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
            Storage::disk('public')->assertMissing('gallery/thumbnails/trashed-poster.jpg');
        });
    }

    /**
     * RefreshDatabase wraps each test in a transaction that never commits, so
     * DB::afterCommit poster-cleanup hooks would not run. Commit the outer
     * transaction, clean this test's committed rows/audit entries, then reopen
     * the transaction expected by RefreshDatabase's teardown.
     */
    private function withinCommittedDatabase(callable $callback): void
    {
        DB::commit();

        try {
            $callback();
        } finally {
            foreach (GalleryItem::query()->withTrashed()->get() as $leftover) {
                $leftover->forceDelete();
            }
            User::query()->whereKey($this->admin->id)->delete();
            DB::table('audit_logs')->delete();
            DB::beginTransaction();
        }
    }
}
