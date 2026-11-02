<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\HomepageSlide;
use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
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
        Storage::fake('local');
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    public function test_usage_reports_an_inactive_slide_only_reference_without_new_usage_list_keys(): void
    {
        $admin = $this->admin();
        $file = MediaFile::factory()->create(['uploaded_by' => $admin->id]);
        HomepageSlide::factory()->create(['media_file_id' => $file->id, 'is_active' => false]);
        $response = $this->actingAs($admin, 'sanctum')->getJson("/api/v1/admin/media-files/{$file->id}/usage")
            ->assertOk()->assertJsonPath('total_references', 1)->assertJsonPath('safe_to_delete', false);
        $this->assertEqualsCanonicalizing(['posts', 'pages', 'collections'], array_keys($response->json('usage')));
        $this->assertSame([], $response->json('usage.posts'));
        $this->assertSame([], $response->json('usage.collections'));
        $this->assertTrue($file->is_used);
        $this->assertSame(1, $file->usage_count);
    }

    #[DataProvider('slideProtectedDeletePaths')]
    public function test_slide_references_protect_each_admin_delete_path(string $path): void
    {
        $admin = $this->admin();
        $file = MediaFile::factory()->create(['uploaded_by' => $admin->id, 'disk' => 'public']);
        Storage::disk('public')->put($file->path, 'shared slide bytes');
        HomepageSlide::factory()->create(['media_file_id' => $file->id, 'is_active' => false]);
        $this->actingAs($admin, 'sanctum');
        if (in_array($path, ['empty-trash', 'purge-expired', 'bulk-force-delete'], true)) {
            $file->delete();
            $file->forceFill(['deleted_at' => now()->subDays(31), 'trash_expires_at' => now()->subDay()])->save();
        }
        if ($path === 'destroy') {
            $this->deleteJson("/api/v1/admin/media-files/{$file->id}")->assertUnprocessable()->assertJsonPath('safe_to_delete', false);
        } elseif ($path === 'trash') {
            $this->postJson("/api/v1/admin/media-files/{$file->id}/trash")->assertUnprocessable()->assertJsonPath('safe_to_delete', false);
        } elseif ($path === 'purge-expired') {
            $this->artisan('media:purge-expired-trash')->assertSuccessful();
        } else {
            $this->postJson('/api/v1/admin/media-files/'.$path, ['ids' => [$file->id]])->assertOk()
                ->assertJsonPath($path === 'bulk-trash' ? 'trashed' : 'deleted', 0)
                ->assertJsonPath('protected.0', $file->id);
        }
        $persisted = MediaFile::withTrashed()->find($file->id);
        $this->assertNotNull($persisted);
        $this->assertSame(in_array($path, ['empty-trash', 'purge-expired', 'bulk-force-delete'], true), $persisted->trashed());
        $this->assertSame('shared slide bytes', Storage::disk('public')->get($file->path));
    }

    public static function slideProtectedDeletePaths(): array
    {
        return array_map(fn (string $path): array => [$path], [
            'destroy',
            'trash',
            'bulk-delete',
            'bulk-trash',
            'bulk-force-delete',
            'empty-trash',
            'purge-expired',
        ]);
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

    private function privatePdf(User $uploader, string $filename): MediaFile
    {
        $path = 'media/private/'.$filename;
        Storage::disk('local')->put($path, '%PDF-1.7 private bytes');

        return MediaFile::query()->create([
            'filename' => basename($path),
            'original_name' => basename($path),
            'mime_type' => 'application/pdf',
            'size' => 22,
            'disk' => 'local',
            'path' => $path,
            'uploaded_by' => $uploader->id,
        ]);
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
        $trashed = $unused->fresh();
        $this->assertNotNull($trashed->deleted_at);
        $this->assertNotNull(
            $trashed->trash_expires_at,
            'bulkDelete must write an expiry so the row is reapable by emptyTrash/purge'
        );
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

    public function test_private_pdf_trash_and_restore_keep_bytes_on_local_disk(): void
    {
        $staff = User::factory()->staff()->create();
        $file = $this->privatePdf($staff, 'trash-restore.pdf');

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$file->id}/trash")
            ->assertOk();

        $trashed = MediaFile::withTrashed()->findOrFail($file->id);
        $this->assertNotNull($trashed->deleted_at);
        $this->assertSame('local', $trashed->disk);
        Storage::disk('local')->assertExists($file->path);
        Storage::disk('public')->assertMissing($file->path);

        // Normal model binding hides trashed files from download until restore.
        $this->actingAs($staff, 'sanctum')
            ->get("/api/v1/admin/media-files/{$file->id}/download")
            ->assertNotFound();

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$file->id}/restore")
            ->assertOk();

        $restored = $file->fresh();
        $this->assertNotNull($restored);
        $this->assertSame('local', $restored->disk);
        Storage::disk('local')->assertExists($restored->path);
        Storage::disk('public')->assertMissing($restored->path);

        $download = $this->actingAs($staff, 'sanctum')
            ->get("/api/v1/admin/media-files/{$file->id}/download");
        $download->assertOk();
        $this->assertSame('%PDF-1.7 private bytes', $download->streamedContent());
    }

    public function test_private_pdf_destroy_removes_bytes_from_local_disk_only(): void
    {
        $admin = $this->admin();
        $file = $this->privatePdf($admin, 'destroy.pdf');

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/media-files/{$file->id}")
            ->assertNoContent();

        Storage::disk('local')->assertMissing($file->path);
        Storage::disk('public')->assertMissing($file->path);
        $deleted = MediaFile::withTrashed()->findOrFail($file->id);
        $this->assertSame('local', $deleted->disk);
        $this->assertNotNull($deleted->deleted_at);
    }

    public function test_private_pdf_bulk_delete_removes_bytes_from_local_disk(): void
    {
        $admin = $this->admin();
        $file = $this->privatePdf($admin, 'bulk-delete.pdf');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-delete', ['ids' => [$file->id]])
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        Storage::disk('local')->assertMissing($file->path);
        Storage::disk('public')->assertMissing($file->path);
        $deleted = MediaFile::withTrashed()->findOrFail($file->id);
        $this->assertSame('local', $deleted->disk);
        $this->assertNotNull($deleted->deleted_at);
    }

    public function test_empty_trash_force_deletes_expired_private_pdf_from_local_disk(): void
    {
        $admin = $this->admin();
        $file = $this->privatePdf($admin, 'expired.pdf');
        $file->deleted_at = Carbon::now()->subDays(31);
        $file->trash_expires_at = Carbon::now()->subDay();
        $file->save();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/empty-trash')
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        Storage::disk('local')->assertMissing($file->path);
        Storage::disk('public')->assertMissing($file->path);
        $this->assertNull(MediaFile::withTrashed()->find($file->id));
    }

    public function test_empty_trash_keeps_unexpired_private_pdf_on_local_disk(): void
    {
        $admin = $this->admin();
        $file = $this->privatePdf($admin, 'not-expired.pdf');
        $file->deleted_at = Carbon::now()->subDay();
        $file->trash_expires_at = Carbon::now()->addDay();
        $file->save();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/media-files/empty-trash')
            ->assertOk()
            ->assertJsonPath('deleted', 0);

        $retained = MediaFile::withTrashed()->findOrFail($file->id);
        $this->assertSame('local', $retained->disk);
        Storage::disk('local')->assertExists($file->path);
        Storage::disk('public')->assertMissing($file->path);
    }

    public function test_private_pdf_bulk_trash_and_restore_keep_bytes_local(): void
    {
        $staff = User::factory()->staff()->create();
        $file = $this->privatePdf($staff, 'bulk-trash-restore.pdf');

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-trash', ['ids' => [$file->id]])
            ->assertOk()
            ->assertJsonPath('trashed', 1);

        $this->assertNotNull($file->fresh()->deleted_at);
        Storage::disk('local')->assertExists($file->path);
        Storage::disk('public')->assertMissing($file->path);

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/media-files/bulk-restore', ['ids' => [$file->id]])
            ->assertOk()
            ->assertJsonPath('restored', 1);

        $restored = $file->fresh();
        $this->assertNotNull($restored);
        $this->assertNull($restored->deleted_at);
        $this->assertSame('local', $restored->disk);
        Storage::disk('local')->assertExists($restored->path);
        Storage::disk('public')->assertMissing($restored->path);
    }

    public function test_content_staff_can_restore_private_pdf_under_existing_role_policy(): void
    {
        $owner = User::factory()->staff()->create();
        $otherStaff = User::factory()->staff()->create();
        $file = $this->privatePdf($owner, 'owned-private.pdf');
        $file->deleted_at = Carbon::now()->subDay();
        $file->trash_expires_at = Carbon::now()->addDays(29);
        $file->save();

        $this->actingAs($otherStaff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$file->id}/restore")
            ->assertOk();

        $restored = $file->fresh();
        $this->assertNotNull($restored);
        $this->assertNull($restored->deleted_at);
        $this->assertSame('local', $restored->disk);
        Storage::disk('local')->assertExists($restored->path);
        Storage::disk('public')->assertMissing($file->path);
    }
}
