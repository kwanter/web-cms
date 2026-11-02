<?php

namespace Tests\Feature;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * B4/B5: trash lifecycle of PurgeExpiredTrash.
 *
 * Covers:
 *  - still-referenced expired media survives purge (isUsed parity)
 *  - expired gallery items are purged with their backing media hard-deleted
 *    (no soft-dead MediaFile rows with NULL trash_expires_at left behind)
 *  - posts derive expiry from deleted_at (30-day TTL, no migration)
 */
class PurgeExpiredTrashTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    private function trashedMedia(User $uploader, bool $referenced): MediaFile
    {
        $file = MediaFile::factory()->create([
            'uploaded_by' => $uploader->id,
            'disk' => 'public',
            'path' => 'media/trash-'.uniqid().'.jpg',
        ]);
        Storage::disk('public')->put($file->path, 'bytes');

        $file->trash_expires_at = now()->subDay();
        $file->save();
        $file->delete();

        if ($referenced) {
            Post::factory()->create([
                'media_items' => [[
                    'id' => $file->id,
                    'title' => 'ref.jpg',
                    'file_path' => $file->path,
                    'mime_type' => 'image/jpeg',
                ]],
            ]);
        }

        return $file;
    }

    public function test_referenced_expired_media_survives_purge(): void
    {
        $referenced = $this->trashedMedia($this->admin(), referenced: true);
        $orphan = $this->trashedMedia($this->admin(), referenced: false);

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertNotNull(MediaFile::withTrashed()->find($referenced->id));
        $this->assertNull(MediaFile::withTrashed()->find($orphan->id));
        Storage::disk('public')->assertExists($referenced->path);
        Storage::disk('public')->assertMissing($orphan->path);
    }

    public function test_gallery_purge_hard_deletes_backing_media(): void
    {
        $uploader = $this->admin();

        $media = MediaFile::factory()->create([
            'uploaded_by' => $uploader->id,
            'disk' => 'public',
            'path' => 'media/gallery-purge.jpg',
        ]);
        Storage::disk('public')->put($media->path, 'bytes');

        $item = GalleryItem::factory()->create([
            'media_type' => 'image',
            'media_file_id' => $media->id,
        ]);
        // Set expiry before soft-delete: save() on an already-trashed row is
        // invisible to the soft-delete scope (same ordering as MediaTrashAction::trash()).
        $item->trash_expires_at = now()->subDay();
        $item->save();
        $item->delete();

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        // No soft-dead row with NULL trash_expires_at may remain.
        $this->assertNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertMissing($media->path);
        $this->assertSame(
            0,
            MediaFile::onlyTrashed()->whereNull('trash_expires_at')->count()
        );
    }

    public function test_null_expiry_media_older_than_30_days_is_purged(): void
    {
        $uploader = $this->admin();
        $file = MediaFile::factory()->create([
            'uploaded_by' => $uploader->id,
            'disk' => 'public',
            'path' => 'media/legacy-null-expiry.jpg',
        ]);
        Storage::disk('public')->put($file->path, 'bytes');

        // Legacy rows written by the old bulkDelete: trashed with no expiry.
        // `NULL < now()` never matches, so the reaper must fall back to
        // deleted_at for these.
        $file->delete();
        $file->forceFill(['deleted_at' => now()->subDays(31), 'trash_expires_at' => null])->save();

        $this->assertNull(MediaFile::onlyTrashed()->find($file->id)->trash_expires_at);

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertNull(MediaFile::withTrashed()->find($file->id));
        Storage::disk('public')->assertMissing($file->path);
    }

    public function test_post_purge_derives_expiry_from_deleted_at(): void
    {
        $admin = $this->admin();

        $old = Post::factory()->create(['post_type' => 'post']);
        $old->delete();
        $old->forceFill(['deleted_at' => now()->subDays(31)])->saveQuietly();

        $recent = Post::factory()->create(['post_type' => 'post']);
        $recent->delete();

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertDatabaseMissing('posts', ['id' => $old->id]);
        $this->assertSoftDeleted('posts', ['id' => $recent->id]);
    }
}
