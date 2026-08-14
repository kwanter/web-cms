<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Ticket 04: protect imported WordPress media from unsafe deletion.
 *
 * Covers:
 *  - usage() reports a media file referenced by posts.media_items
 *  - safe_to_delete is false for referenced imported media
 *  - destroy(), trash() refuse referenced imported media
 *  - bulkDelete(), bulkTrash() skip referenced ids and report protected ids
 *  - emptyTrash() refuses an expired trashed referenced file and does not force-delete it
 *  - is_used / usage_count accessors reflect JSON-backed references
 */
class MediaFileDeleteProtectionTest extends TestCase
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

    private function referencedFile(User $uploader): MediaFile
    {
        $file = MediaFile::factory()->create([
            'uploaded_by' => $uploader->id,
            'disk' => 'public',
            'path' => 'imports/wordpress/2026/07/test.jpg',
        ]);

        Storage::disk('public')->put($file->path, 'fake-bytes');

        Post::factory()->create([
            'slug' => 'imported-post-'.uniqid(),
            'media_items' => [[
                'id' => $file->id,
                'title' => 'test.jpg',
                'file_path' => $file->path,
                'mime_type' => 'image/jpeg',
                'source' => 'wordpress-rest',
                'original_url' => 'https://www.pn-tanahgrogot.go.id/wp-content/uploads/2026/07/test.jpg',
                'canonical_url' => 'https://www.pn-tanahgrogot.go.id/wp-content/uploads/2026/07/test.jpg',
            ]],
        ]);

        return $file;
    }

    public function test_usage_reports_file_referenced_by_posts_media_items(): void
    {
        $admin = $this->admin();
        $file = $this->referencedFile($admin);

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/admin/media-files/{$file->id}/usage");

        $response->assertStatus(200)
            ->assertJsonPath('total_references', 1)
            ->assertJsonPath('safe_to_delete', false);

        $this->assertCount(1, $response->json('usage.posts'));
    }

    public function test_safe_to_delete_is_false_for_referenced_imported_media(): void
    {
        $admin = $this->admin();
        $file = $this->referencedFile($admin);

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/admin/media-files/{$file->id}/usage");

        $response->assertStatus(200);
        $this->assertFalse($response->json('safe_to_delete'));
        $this->assertGreaterThan(0, $response->json('total_references'));
    }

    public function test_destroy_refuses_referenced_imported_media(): void
    {
        $admin = $this->admin();
        $file = $this->referencedFile($admin);

        $response = $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/media-files/{$file->id}");

        $response->assertStatus(422)
            ->assertJsonPath('safe_to_delete', false);

        $this->assertNotNull(
            MediaFile::withTrashed()->find($file->id),
            'destroy() must not remove a referenced media file from storage or DB.',
        );
        $this->assertTrue(Storage::disk('public')->exists($file->path));
    }

    public function test_similar_media_ids_do_not_block_deletion(): void
    {
        $admin = $this->admin();
        $file = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'imports/wordpress/2026/07/safe.jpg',
        ]);
        Storage::disk('public')->put($file->path, 'fake-bytes');

        Post::factory()->create([
            'slug' => 'other-media-'.uniqid(),
            'media_items' => [[
                'id' => $file->id * 10,
                'title' => 'other.jpg',
                'file_path' => 'imports/wordpress/2026/07/other.jpg',
            ]],
        ]);

        $usage = $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/admin/media-files/{$file->id}/usage");

        $usage->assertStatus(200)
            ->assertJsonPath('total_references', 0)
            ->assertJsonPath('safe_to_delete', true);

        $response = $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/media-files/{$file->id}");

        $response->assertNoContent();
        $this->assertNotNull(MediaFile::withTrashed()->find($file->id)?->deleted_at);
    }

    public function test_bulk_delete_skips_referenced_ids_and_reports_protected(): void
    {
        $admin = $this->admin();
        $referenced = $this->referencedFile($admin);

        $unused = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'uploads/unused.jpg',
        ]);
        Storage::disk('public')->put($unused->path, 'fake-bytes');

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-delete', [
                'ids' => [$referenced->id, $unused->id],
            ]);

        $response->assertStatus(200);
        $this->assertSame(1, $response->json('deleted'));
        $this->assertEqualsCanonicalizing(
            [$referenced->id],
            $response->json('protected'),
        );

        $this->assertNotNull(MediaFile::withTrashed()->find($referenced->id));
        // bulkDelete soft-deletes unused files; the protected one must remain untouched.
        $this->assertNotNull($unused->fresh()->deleted_at);
    }

    public function test_trash_refuses_referenced_imported_media(): void
    {
        $admin = $this->admin();
        $file = $this->referencedFile($admin);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$file->id}/trash");

        $response->assertStatus(422)
            ->assertJsonPath('safe_to_delete', false);

        $this->assertNull(
            $file->fresh()->deleted_at,
            'trash() must not soft-delete a referenced media file.',
        );
    }

    public function test_bulk_trash_skips_referenced_ids_and_reports_protected(): void
    {
        $admin = $this->admin();
        $referenced = $this->referencedFile($admin);

        $unused = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'uploads/unused-trash.jpg',
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-trash', [
                'ids' => [$referenced->id, $unused->id],
            ]);

        $response->assertStatus(200);
        $this->assertSame(1, $response->json('trashed'));
        $this->assertEqualsCanonicalizing(
            [$referenced->id],
            $response->json('protected'),
        );

        $this->assertNull($referenced->fresh()->deleted_at);
        $this->assertNotNull($unused->fresh()->deleted_at);
    }

    public function test_empty_trash_does_not_force_delete_referenced_expired_files(): void
    {
        $admin = $this->admin();
        $referenced = $this->referencedFile($admin);

        $referenced->deleted_at = Carbon::now()->subDays(31);
        $referenced->trash_expires_at = Carbon::now()->subDay();
        $referenced->save();

        $expiredUnused = MediaFile::factory()->create([
            'uploaded_by' => $admin->id,
            'disk' => 'public',
            'path' => 'uploads/expired.jpg',
        ]);
        $expiredUnused->deleted_at = Carbon::now()->subDays(31);
        $expiredUnused->trash_expires_at = Carbon::now()->subDay();
        $expiredUnused->save();

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/empty-trash');

        $response->assertStatus(200);
        $this->assertSame(1, $response->json('deleted'));
        $this->assertEqualsCanonicalizing(
            [$referenced->id],
            $response->json('protected'),
        );

        // Referenced trashed file must still exist (not force-deleted).
        $this->assertNotNull(MediaFile::withTrashed()->find($referenced->id));
        $this->assertNull(MediaFile::withTrashed()->find($expiredUnused->id));
    }

    public function test_is_used_and_usage_count_reflect_json_referenced_media(): void
    {
        $admin = $this->admin();
        $file = $this->referencedFile($admin);

        $this->assertTrue((bool) $file->fresh()->is_used);
        $this->assertGreaterThan(0, (int) $file->fresh()->usage_count);

        $fresh = $file->fresh();
        $this->assertSame(1, (int) $fresh->usage_count);
        $this->assertTrue((bool) $fresh->is_used);
    }
}
