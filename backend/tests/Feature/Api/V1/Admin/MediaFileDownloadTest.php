<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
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
}
