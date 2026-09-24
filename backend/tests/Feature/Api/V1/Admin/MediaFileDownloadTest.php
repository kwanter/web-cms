<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MediaFileDownloadTest extends TestCase
{
    use RefreshDatabase;

    public function test_download_returns_404_when_file_missing_from_disk(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);

        Storage::fake('local');
        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => 'media/test.png',
            'original_name' => 'test.png',
        ]);

        // Do NOT put the file on disk. Simulate post-orphaning.

        $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/admin/media-files/{$file->id}/download")
            ->assertNotFound();
    }

    public function test_download_succeeds_when_file_present(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);

        Storage::fake('local');
        Storage::disk('local')->put('media/test.png', 'fake-png-bytes');

        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => 'media/test.png',
            'original_name' => 'test.png',
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->get("/api/v1/admin/media-files/{$file->id}/download");

        $response->assertOk();
        $this->assertEquals('fake-png-bytes', $response->streamedContent());
    }

    public function test_authenticated_staff_can_download_a_private_pdf_without_cache(): void
    {
        $uploader = User::factory()->create(['role' => 'staff_humas']);
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $path = 'media/private-report.pdf';
        $bytes = "%PDF-1.7\nprivate report bytes";

        Storage::fake('local');
        Storage::disk('local')->put($path, $bytes);
        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => $path,
            'mime_type' => 'application/pdf',
            'original_name' => 'private-report.pdf',
            'uploaded_by' => $uploader->id,
        ]);

        $response = $this->actingAs($staff, 'sanctum')
            ->get("/api/v1/admin/media-files/{$file->id}/download");

        $response->assertOk();
        $this->assertSame($bytes, $response->streamedContent());
        $this->assertSame('application/pdf', $response->headers->get('Content-Type'));
        $this->assertEqualsCanonicalizing(
            ['private', 'no-store'],
            array_map('trim', explode(',', (string) $response->headers->get('Cache-Control'))),
        );
    }

    public function test_anonymous_users_cannot_download_a_private_pdf_by_media_id(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('media/private-report.pdf', '%PDF-1.7');
        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => 'media/private-report.pdf',
            'mime_type' => 'application/pdf',
        ]);

        $this->getJson("/api/v1/admin/media-files/{$file->id}/download")
            ->assertUnauthorized();
    }

    public function test_anonymous_users_cannot_resolve_a_pdf_anchor_by_path(): void
    {
        $this->getJson('/api/v1/admin/media-files/resolve-pdf?'.http_build_query([
            'path' => 'media/private-report.pdf',
            'post_type' => 'post',
            'post_id' => 1,
        ]))->assertUnauthorized();
    }

    public function test_pdf_anchor_lookup_rejects_traversal_paths(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/media-files/resolve-pdf?'.http_build_query([
                'path' => 'media/../private-report.pdf',
                'post_type' => 'post',
                'post_id' => 1,
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('path');
    }

    public function test_authenticated_staff_can_resolve_a_pdf_anchor_for_an_owned_post(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $path = 'media/private-report.pdf';
        Storage::fake('local');
        Storage::disk('local')->put($path, '%PDF-1.7 private report');
        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => $path,
            'mime_type' => 'application/pdf',
        ]);
        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $staff->id,
            'content' => "<p><a href=\"/storage/{$path}#page=2\">Report</a></p>",
        ]);

        $response = $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/media-files/resolve-pdf?'.http_build_query([
                'path' => $path,
                'post_type' => 'post',
                'post_id' => $post->id,
            ]));

        $response->assertOk();
        $this->assertSame(['id' => $file->id], $response->json());
    }

    public function test_staff_cannot_resolve_a_pdf_anchor_for_another_authors_page(): void
    {
        $owner = User::factory()->create(['role' => 'admin_it']);
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $path = 'attachments/private-report.pdf';
        Storage::fake('local');
        Storage::disk('local')->put($path, '%PDF-1.7 private report');
        MediaFile::factory()->create([
            'disk' => 'local',
            'path' => $path,
            'mime_type' => 'application/pdf',
        ]);
        $page = Post::factory()->create([
            'post_type' => 'page',
            'author_id' => $owner->id,
            'content' => "<p><a href=\"/storage/{$path}\">Report</a></p>",
        ]);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/media-files/resolve-pdf?'.http_build_query([
                'path' => $path,
                'post_type' => 'page',
                'post_id' => $page->id,
            ]))
            ->assertForbidden();
    }

    public function test_authenticated_page_author_can_resolve_a_private_pdf_anchor(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $path = 'attachments/page-report.pdf';
        Storage::fake('local');
        Storage::disk('local')->put($path, '%PDF-1.7 page report');
        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => $path,
            'mime_type' => 'application/pdf',
        ]);
        $page = Post::factory()->create([
            'post_type' => 'page',
            'author_id' => $staff->id,
            'content' => "<p><a href=\"/storage/{$path}\">Report</a></p>",
        ]);

        $response = $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/media-files/resolve-pdf?'.http_build_query([
                'path' => $path,
                'post_type' => 'page',
                'post_id' => $page->id,
            ]));

        $response->assertOk();
        $this->assertSame(['id' => $file->id], $response->json());
    }

    public function test_pdf_anchor_lookup_rejects_a_missing_physical_file(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $path = 'media/missing-report.pdf';
        Storage::fake('local');
        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => $path,
            'mime_type' => 'application/pdf',
        ]);
        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $staff->id,
            'content' => "<p><a href=\"/storage/{$path}\">Report</a></p>",
        ]);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/media-files/resolve-pdf?'.http_build_query([
                'path' => $path,
                'post_type' => 'post',
                'post_id' => $post->id,
            ]))
            ->assertNotFound();

        $this->assertDatabaseHas('media_files', ['id' => $file->id]);
    }

    public function test_pdf_anchor_lookup_requires_an_exact_saved_reference(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);
        $path = 'media/report.pdf';
        Storage::fake('local');
        Storage::disk('local')->put($path, '%PDF-1.7 report');
        MediaFile::factory()->create([
            'disk' => 'local',
            'path' => $path,
            'mime_type' => 'application/pdf',
        ]);
        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $staff->id,
            'content' => '<p><a href="/storage/media/report.pdf-copy">Report</a></p>',
        ]);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/media-files/resolve-pdf?'.http_build_query([
                'path' => $path,
                'post_type' => 'post',
                'post_id' => $post->id,
            ]))
            ->assertNotFound();
    }

    public function test_public_pdf_download_still_works(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);
        $path = 'media/public-report.pdf';
        $bytes = "%PDF-1.7\npublic report bytes";

        Storage::fake('public');
        Storage::disk('public')->put($path, $bytes);
        $file = MediaFile::factory()->create([
            'disk' => 'public',
            'path' => $path,
            'mime_type' => 'application/pdf',
            'original_name' => 'public-report.pdf',
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->get("/api/v1/admin/media-files/{$file->id}/download");

        $response->assertOk();
        $this->assertSame($bytes, $response->streamedContent());
    }
}
