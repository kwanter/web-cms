<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\GalleryItem;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PostObserverTest extends TestCase
{
    use RefreshDatabase;

    public function test_sync_to_gallery_mirrors_media_and_writes_audit_logs(): void
    {
        $user = User::factory()->create([
            'role' => 'staff_humas',
        ]);

        $this->actingAs($user);

        $post = Post::query()->create([
            'title' => 'Galeri Kegiatan',
            'slug' => 'galeri-kegiatan',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'author_id' => $user->id,
            'published_at' => now(),
            'sync_to_gallery' => false,
        ]);

        PostMedia::query()->create([
            'post_id' => $post->id,
            'media_type' => 'image',
            'file_path' => 'tests/gallery/kegiatan.jpg',
            'original_name' => 'kegiatan.jpg',
            'mime_type' => 'image/jpeg',
            'size' => 102400,
            'sort_order' => 1,
        ]);

        $post->update([
            'sync_to_gallery' => true,
            'featured_image_path' => 'tests/gallery/kegiatan.jpg',
        ]);

        $this->assertDatabaseHas(GalleryItem::class, [
            'source_post_id' => $post->id,
            'file_path' => 'tests/gallery/kegiatan.jpg',
            'title' => 'Kegiatan',
        ]);

        $this->assertGreaterThanOrEqual(2, AuditLog::query()->where('module', 'posts')->count());
    }
}
