<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Post;
use App\Models\PostMedia;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Regression coverage for the orphan-media cleanup that runs when a
 * post's content is edited.
 *
 * Background: the cleanup was gated on `$post->isDirty('content')`
 * AFTER `$post->update()`, which is always false (Eloquent clears dirty
 * state during the write). The block was dead code and media leaked.
 * See coding-quality-fallow/references/laravel-review-anti-slop-bugs.md
 * pattern #1.
 */
class PostMediaOrphanCleanupTest extends TestCase
{
    use RefreshDatabase;

    public function test_removing_media_reference_from_post_content_cleans_up_orphan(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create(['role' => 'admin_it']);

        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'type_category' => 'berita',
            'author_id' => $admin->id,
            'content' => '<p>Body.</p>',
        ]);

        // Seed a tracked PostMedia whose file actually exists in the fake disk.
        $upload = UploadedFile::fake()->image('court-photo.jpg')->store("posts/{$post->id}/media", 'public');

        $media = PostMedia::query()->create([
            'post_id' => $post->id,
            'media_type' => 'image',
            'file_path' => $upload,
            'original_name' => 'court-photo.jpg',
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'size' => 1234,
            'sort_order' => 1,
        ]);

        // Sanity: file exists before edit.
        $this->assertTrue(Storage::disk('public')->exists($upload));

        // First, PUT content that references the media (no cleanup expected).
        $referencingContent = '<p><img src="/storage/'.$upload.'" alt="court" /></p>';

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$post->id}", [
                'title' => $post->title,
                'slug' => $post->slug,
                'content' => $referencingContent,
                'status' => 'published',
                'type_category' => 'berita',
            ])
            ->assertOk();

        $this->assertDatabaseHas('post_media', ['id' => $media->id]);
        $this->assertTrue(Storage::disk('public')->exists($upload));

        // Now PUT content that NO LONGER references the media -> must clean up.
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$post->id}", [
                'title' => $post->title,
                'slug' => $post->slug,
                'content' => '<p>Content with no images.</p>',
                'status' => 'published',
                'type_category' => 'berita',
            ])
            ->assertOk();

        // Regression assertions: orphan record + file are gone.
        $this->assertDatabaseMissing('post_media', ['id' => $media->id]);
        $this->assertFalse(Storage::disk('public')->exists($upload));
    }

    public function test_removing_media_reference_from_page_content_cleans_up_orphan(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create(['role' => 'admin_it']);

        $page = Post::factory()->create([
            'post_type' => 'page',
            'status' => 'published',
            'author_id' => $admin->id,
            'content' => '<p>Page body.</p>',
        ]);

        $upload = UploadedFile::fake()->image('doc.jpg')->store("posts/{$page->id}/media", 'public');

        $media = PostMedia::query()->create([
            'post_id' => $page->id,
            'media_type' => 'image',
            'file_path' => $upload,
            'original_name' => 'doc.jpg',
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'size' => 4321,
            'sort_order' => 1,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/pages/{$page->id}", [
                'title' => $page->title,
                'slug' => $page->slug,
                'content' => '<p>No media here.</p>',
                'status' => 'published',
            ])
            ->assertOk();

        $this->assertDatabaseMissing('post_media', ['id' => $media->id]);
        $this->assertFalse(Storage::disk('public')->exists($upload));
    }
}
