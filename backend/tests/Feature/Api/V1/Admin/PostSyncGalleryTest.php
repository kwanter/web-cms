<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Actions\SyncPostGalleryAction;
use App\Models\GalleryItem;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PostSyncGalleryTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected Post $post;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        $this->post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'sync_to_gallery' => true,
            'published_at' => now(),
        ]);
    }

    public function test_sync_creates_gallery_items_for_synced_media(): void
    {
        $media = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post);

        $this->assertSame(1, GalleryItem::where('source_post_id', $this->post->id)->count());
        $this->assertDatabaseHas('gallery_items', [
            'source_post_id' => $this->post->id,
            'file_path' => 'posts/photo1.jpg',
        ]);
    }

    public function test_untoggling_media_sync_deletes_orphaned_gallery_item(): void
    {
        $media1 = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);
        $media2 = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo2.jpg',
            'original_name' => 'photo2.jpg',
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 1,
        ]);

        // Initial sync — both items in gallery
        app(SyncPostGalleryAction::class)->execute($this->post);
        $this->assertSame(2, GalleryItem::where('source_post_id', $this->post->id)->count());

        // Untoggle media2
        $media2->update(['sync_to_gallery' => false]);

        app(SyncPostGalleryAction::class)->execute($this->post->fresh());

        // Only media1's gallery item remains
        $this->assertSame(1, GalleryItem::where('source_post_id', $this->post->id)->count());
        $this->assertDatabaseHas('gallery_items', [
            'source_post_id' => $this->post->id,
            'file_path' => 'posts/photo1.jpg',
        ]);
        $this->assertDatabaseMissing('gallery_items', [
            'source_post_id' => $this->post->id,
            'file_path' => 'posts/photo2.jpg',
        ]);
    }

    public function test_untoggling_all_media_deletes_all_gallery_items(): void
    {
        $media = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post);
        $this->assertSame(1, GalleryItem::where('source_post_id', $this->post->id)->count());

        // Untoggle the only media
        $media->update(['sync_to_gallery' => false]);
        app(SyncPostGalleryAction::class)->execute($this->post->fresh());

        $this->assertSame(0, GalleryItem::where('source_post_id', $this->post->id)->count());
    }

    public function test_does_not_delete_manual_gallery_items(): void
    {
        // Gallery item NOT linked to any post (manually created)
        GalleryItem::create([
            'title' => 'Manual Item',
            'media_type' => 'image',
            'file_path' => 'gallery/manual.jpg',
            'disk' => 'public',
            'is_active' => true,
        ]);

        PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post);

        // Manual item should still exist
        $this->assertDatabaseHas('gallery_items', [
            'file_path' => 'gallery/manual.jpg',
            'source_post_id' => null,
        ]);
    }

    public function test_untoggling_embed_sync_deletes_embed_gallery_item(): void
    {
        $embed = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'video_embed',
            'embed_url' => 'https://youtube.com/watch?v=abc123',
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post);
        $this->assertSame(1, GalleryItem::where('source_post_id', $this->post->id)->count());

        $embed->update(['sync_to_gallery' => false]);
        app(SyncPostGalleryAction::class)->execute($this->post->fresh());

        $this->assertSame(0, GalleryItem::where('source_post_id', $this->post->id)->count());
    }

    public function test_mixed_media_sync_selectively_deletes(): void
    {
        $image = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);
        $embed = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'video_embed',
            'embed_url' => 'https://youtube.com/watch?v=xyz',
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 1,
        ]);
        $upload = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'video_upload',
            'file_path' => 'posts/video1.mp4',
            'original_name' => 'video1.mp4',
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 2,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post);
        $this->assertSame(3, GalleryItem::where('source_post_id', $this->post->id)->count());

        // Untoggle the embed only
        $embed->update(['sync_to_gallery' => false]);
        app(SyncPostGalleryAction::class)->execute($this->post->fresh());

        // Image + upload remain, embed deleted
        $remaining = GalleryItem::where('source_post_id', $this->post->id)->get();
        $this->assertSame(2, $remaining->count());
        $this->assertSame(['posts/photo1.jpg', 'posts/video1.mp4'], $remaining->pluck('file_path')->sort()->values()->all());
    }

    public function test_api_update_media_triggers_sync_and_deletes_orphan(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $media1 = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);
        $media2 = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo2.jpg',
            'original_name' => 'photo2.jpg',
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 1,
        ]);

        // Sync both
        app(SyncPostGalleryAction::class)->execute($this->post);
        $this->assertSame(2, GalleryItem::where('source_post_id', $this->post->id)->count());

        // Untoggle media2 via API
        $response = $this->putJson("/api/v1/admin/posts/{$this->post->id}/media/{$media2->id}", [
            'sync_to_gallery' => false,
        ]);

        $response->assertOk();
        $this->assertSame(1, GalleryItem::where('source_post_id', $this->post->id)->count());
        $this->assertDatabaseMissing('gallery_items', [
            'source_post_id' => $this->post->id,
            'file_path' => 'posts/photo2.jpg',
        ]);
    }

    public function test_per_media_sync_works_even_when_post_level_sync_is_off(): void
    {
        // Post-level sync disabled
        $this->post->update(['sync_to_gallery' => false]);

        PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post->fresh());

        // Per-media toggle should still create gallery item
        $this->assertSame(1, GalleryItem::where('source_post_id', $this->post->id)->count());
        $this->assertDatabaseHas('gallery_items', [
            'source_post_id' => $this->post->id,
            'file_path' => 'posts/photo1.jpg',
        ]);
    }

    public function test_draft_post_sync_deletes_all_gallery_items(): void
    {
        $this->post->update(['status' => 'draft']);

        PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post->fresh());

        $this->assertSame(0, GalleryItem::where('source_post_id', $this->post->id)->count());
    }

    public function test_page_type_sync_deletes_all_gallery_items(): void
    {
        $this->post->update(['post_type' => 'page']);

        PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'pages/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        app(SyncPostGalleryAction::class)->execute($this->post->fresh());

        $this->assertSame(0, GalleryItem::where('source_post_id', $this->post->id)->count());
    }

    public function test_toggling_sync_on_auto_names_media_with_post_title(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $media = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'title' => 'original_file.jpg',
            'sync_to_gallery' => false,
            'sort_order' => 0,
        ]);

        $response = $this->putJson("/api/v1/admin/posts/{$this->post->id}/media/{$media->id}", [
            'sync_to_gallery' => true,
        ]);

        $response->assertOk();
        $freshMedia = $media->fresh();

        // Title should be "Post Title - DD Mon YYYY HH:MM"
        $this->assertStringStartsWith($this->post->title . ' - ', $freshMedia->title);
        $this->assertNotEquals('original_file.jpg', $freshMedia->title);
    }

    public function test_auto_name_does_not_overwrite_custom_title(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $media = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'title' => 'original_file.jpg',
            'sync_to_gallery' => false,
            'sort_order' => 0,
        ]);

        $response = $this->putJson("/api/v1/admin/posts/{$this->post->id}/media/{$media->id}", [
            'sync_to_gallery' => true,
            'title' => 'My Custom Title',
        ]);

        $response->assertOk();
        $this->assertSame('My Custom Title', $media->fresh()->title);
    }

    public function test_already_synced_media_does_not_get_renamed(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $media = PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/photo1.jpg',
            'original_name' => 'photo1.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'disk' => 'public',
            'title' => 'My Custom Title',
            'sync_to_gallery' => true,
            'sort_order' => 0,
        ]);

        // Update caption while already synced — title should NOT change
        $response = $this->putJson("/api/v1/admin/posts/{$this->post->id}/media/{$media->id}", [
            'sync_to_gallery' => true,
            'caption' => 'New caption',
        ]);

        $response->assertOk();
        $this->assertSame('My Custom Title', $media->fresh()->title);
    }
}
