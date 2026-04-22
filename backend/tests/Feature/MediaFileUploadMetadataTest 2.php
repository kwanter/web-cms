<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MediaFileUploadMetadataTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_can_upload_file_with_alt_text_and_description(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $file = UploadedFile::fake()->image('test.jpg');

        $response = $this->postJson('/api/v1/admin/media-files', [
            'file' => $file,
            'alt_text' => 'Test alt text',
            'description' => 'Test description',
        ]);

        $response->assertStatus(201);

        $this->assertDatabaseHas('media_files', [
            'alt_text' => 'Test alt text',
            'description' => 'Test description',
        ]);
    }
}