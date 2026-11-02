<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use App\Services\Media\MediaFileService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GalleryTrashSemanticsTest extends TestCase
{
    use RefreshDatabase;

    protected function adminIt(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    /** MediaFile with a real (faked) file on disk. */
    protected function mediaFile(): MediaFile
    {
        Storage::fake('public');
        $media = MediaFile::factory()->create([
            'disk' => 'public',
            'path' => 'media/'.uniqid('file-').'.jpg',
            'original_name' => 'photo.jpg',
            'mime_type' => 'image/jpeg',
        ]);
        Storage::disk('public')->put($media->path, 'binary');

        return $media;
    }

    /** Mark the media as used: a post references its id in media_items JSON. */
    protected function referenceFromPost(MediaFile $media): void
    {
        Post::factory()->create(['media_items' => [['id' => $media->id]]]);
    }

    protected function expiredGalleryItem(MediaFile $media): GalleryItem
    {
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);
        $item->moveToTrash();
        GalleryItem::onlyTrashed()->whereKey($item->id)->update(['trash_expires_at' => now()->subDay()]);

        return $item;
    }

    public function test_empty_gallery_trash_preserves_referenced_media(): void
    {
        $media = $this->mediaFile();
        $this->referenceFromPost($media);
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);
        $item->moveToTrash();

        $this->actingAs($this->adminIt(), 'sanctum')
            ->deleteJson('/api/v1/admin/gallery/empty-trash')
            ->assertOk();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNotNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertExists($media->path);
    }

    public function test_nightly_purge_preserves_referenced_media(): void
    {
        $media = $this->mediaFile();
        $this->referenceFromPost($media);
        $item = $this->expiredGalleryItem($media);

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNotNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertExists($media->path);
    }

    public function test_nightly_purge_preserves_live_sibling_gallery_item(): void
    {
        $media = $this->mediaFile();
        $expired = $this->expiredGalleryItem($media);
        $liveSibling = GalleryItem::factory()->create(['media_file_id' => $media->id]);

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        // The expired item is gone…
        $this->assertDatabaseMissing('gallery_items', ['id' => $expired->id]);
        // …but the live sibling sharing the same backing file must survive,
        // and the file itself must be protected by that live link.
        $fresh = GalleryItem::find($liveSibling->id);
        $this->assertNotNull($fresh);
        $this->assertNull($fresh->deleted_at);
        $this->assertNotNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertExists($media->path);
    }

    public function test_media_restore_clears_gallery_item_expiry(): void
    {
        $media = $this->mediaFile();
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);

        $service = app(MediaFileService::class);
        $service->bulkTrash(collect([$media]));

        $trashed = GalleryItem::withTrashed()->find($item->id);
        $this->assertNotNull($trashed);
        $this->assertNotNull($trashed->trash_expires_at);

        $service->bulkRestore(collect([$media]));

        $restored = GalleryItem::withTrashed()->find($item->id);
        $this->assertNotNull($restored);
        $this->assertNull($restored->deleted_at);
        $this->assertNull($restored->trash_expires_at, 'restored items must not keep a stale expiry');
    }

    public function test_media_trash_cascade_writes_gallery_item_audit_rows(): void
    {
        $media = $this->mediaFile();
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);

        app(MediaFileService::class)->bulkTrash(collect([$media]));

        // GalleryItem is observed by AuditObserver (AppServiceProvider); the
        // cascade must keep emitting the per-item delete audit it always did —
        // a bulk update would silently drop it (audit follow-up).
        $this->assertDatabaseHas('audit_logs', [
            'action_type' => 'delete',
            'module' => 'gallery_items',
            'record_type' => GalleryItem::class,
            'record_id' => $item->id,
        ]);
    }

    public function test_nightly_purge_still_deletes_unreferenced_media(): void
    {
        $media = $this->mediaFile();
        $item = $this->expiredGalleryItem($media);

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertMissing($media->path);
    }

    public function test_media_trash_cascade_sets_gallery_item_expiry(): void
    {
        $media = $this->mediaFile();
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);

        app(MediaFileService::class)->bulkTrash(collect([$media]));

        $fresh = GalleryItem::withTrashed()->find($item->id);
        $this->assertNotNull($fresh);
        $this->assertNotNull($fresh->deleted_at, 'cascade must soft-delete the item, not only set expiry');
        $this->assertNotNull($fresh->trash_expires_at);
    }

    public function test_destroy_sets_expiry_so_rows_are_reapable(): void
    {
        $media = $this->mediaFile();
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);

        // Force-delete the gallery item as admin_it (destroys the media record).
        $this->actingAs($this->adminIt(), 'sanctum')
            ->deleteJson("/api/v1/admin/gallery/{$item->id}?force=1")
            ->assertNoContent();

        $row = MediaFile::withTrashed()->find($media->id);
        $this->assertNotNull($row);
        $this->assertNotNull($row->trash_expires_at, 'destroyed media rows must carry an expiry so a purge can reap them');

        // After the window, the media empty-trash service reaps the row.
        $this->travel(31)->days();
        app(MediaFileService::class)->emptyTrash();
        $this->assertNull(MediaFile::withTrashed()->find($media->id));
    }

    public function test_bulk_force_delete_removes_selected_item_and_unreferenced_media(): void
    {
        $media = $this->mediaFile();
        $item = $this->expiredGalleryItem($media);

        $this->actingAs($this->adminIt(), 'sanctum')
            ->postJson('/api/v1/admin/gallery/bulk-force-delete', ['ids' => [$item->id]])
            ->assertOk()
            ->assertExactJson(['deleted' => 1, 'protected' => 0]);

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertMissing($media->path);
    }

    public function test_bulk_force_delete_preserves_referenced_media(): void
    {
        $media = $this->mediaFile();
        $this->referenceFromPost($media);
        $item = $this->expiredGalleryItem($media);

        $this->actingAs($this->adminIt(), 'sanctum')
            ->postJson('/api/v1/admin/gallery/bulk-force-delete', ['ids' => [$item->id]])
            ->assertOk()
            ->assertExactJson(['deleted' => 1, 'protected' => 1]);

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNotNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertExists($media->path);
    }

    public function test_bulk_force_delete_leaves_unselected_items(): void
    {
        $selected = $this->expiredGalleryItem($this->mediaFile());
        $kept = $this->expiredGalleryItem($this->mediaFile());

        $this->actingAs($this->adminIt(), 'sanctum')
            ->postJson('/api/v1/admin/gallery/bulk-force-delete', ['ids' => [$selected->id]])
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        $this->assertDatabaseMissing('gallery_items', ['id' => $selected->id]);
        $this->assertNotNull(GalleryItem::withTrashed()->find($kept->id));
    }
}
