<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PostDuplicateMediaCleanupTest extends TestCase
{
    use RefreshDatabase;

    public function test_editing_duplicated_post_preserves_physical_media_still_referenced_by_original_post(): void
    {
        Storage::fake('public');

        $staff = User::factory()->create(['role' => 'staff_humas']);
        $upload = UploadedFile::fake()->image('shared-court.jpg')->store('posts/1/media', 'public');

        $original = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'type_category' => 'berita',
            'author_id' => $staff->id,
            'content' => '<p><img src="/storage/'.$upload.'" alt="shared" /></p>',
        ]);

        $originalMedia = PostMedia::query()->create([
            'post_id' => $original->id,
            'media_type' => 'image',
            'file_path' => $upload,
            'original_name' => 'shared-court.jpg',
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'size' => 1234,
            'sort_order' => 1,
        ]);

        $dupResponse = $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/posts/{$original->id}/duplicate")
            ->assertCreated();

        $duplicateId = (int) $dupResponse->json('data.id');
        $this->assertGreaterThan(0, $duplicateId);

        $this->actingAs($staff, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$duplicateId}", [
                'content' => '<p>Updated copy without image.</p>',
            ])
            ->assertOk();

        $this->assertDatabaseHas('post_media', ['id' => $originalMedia->id]);
        $this->assertTrue(Storage::disk('public')->exists($upload));
    }

    public function test_removing_post_media_does_not_delete_file_tracked_by_active_media_file(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create(['role' => 'admin_it']);
        $upload = UploadedFile::fake()->image('library-asset.jpg')->store('media', 'public');

        MediaFile::factory()->create([
            'disk' => 'public',
            'path' => $upload,
            'uploaded_by' => $admin->id,
        ]);

        $post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'type_category' => 'berita',
            'author_id' => $admin->id,
            'content' => '<p><img src="/storage/'.$upload.'" alt="asset" /></p>',
        ]);

        $media = PostMedia::query()->create([
            'post_id' => $post->id,
            'media_type' => 'image',
            'file_path' => $upload,
            'original_name' => 'library-asset.jpg',
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'size' => 1234,
            'sort_order' => 1,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$post->id}", [
                'content' => '<p>Detached from post.</p>',
            ])
            ->assertOk();

        $this->assertDatabaseMissing('post_media', ['id' => $media->id]);
        $this->assertTrue(Storage::disk('public')->exists($upload));
    }
}
