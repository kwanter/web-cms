<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MediaFileEnhancedApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_can_update_file_metadata(): void
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $this->actingAs($user);

        $response = $this->patchJson("/api/v1/admin/media-files/{$file->id}", [
            'alt_text' => 'New alt text',
            'description' => 'New description',
            'is_favorite' => true,
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('media_files', [
            'id' => $file->id,
            'alt_text' => 'New alt text',
            'description' => 'New description',
            'is_favorite' => true,
        ]);
    }

    public function test_can_move_file_to_trash(): void
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create();

        $this->actingAs($user);

        $response = $this->postJson("/api/v1/admin/media-files/{$file->id}/trash");

        $response->assertStatus(200);

        $this->assertNotNull($file->fresh()->deleted_at);
    }

    public function test_can_restore_file_from_trash(): void
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create();
        $file->delete();

        $this->actingAs($user);

        $response = $this->postJson("/api/v1/admin/media-files/{$file->id}/restore");

        $response->assertStatus(200);

        $this->assertNull($file->fresh()->deleted_at);
    }
}