<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Pins the admin MediaFile wire shape (MediaFileResource).
 *
 * Frontend mirror: frontend/src/lib/cms-admin-types.ts (AdminMediaFile).
 * If this test fails, the API contract changed — update BOTH sides.
 */
class MediaFileContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_admin_media_file_index_wire_shape(): void
    {
        MediaFile::factory()->create(['uploaded_by' => $this->admin->id]);

        $response = $this->getJson('/api/v1/admin/media-files');

        $response->assertOk();
        $item = $response->json('data.0');

        $this->assertSame(
            [
                'alt_text', 'created_at', 'description', 'disk', 'filename',
                'formatted_size', 'id', 'is_favorite', 'is_image', 'is_pdf',
                'is_video', 'mime_type', 'original_name', 'path', 'size',
                'updated_at', 'uploaded_by', 'uploader', 'url',
            ],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertIsBool($item['is_favorite']);
        $this->assertIsString($item['created_at']);
    }

    public function test_admin_media_file_store_wire_shape(): void
    {
        Storage::fake('public');

        $response = $this->postJson('/api/v1/admin/media-files', [
            'file' => UploadedFile::fake()->image('photo.jpg', 100, 100),
        ]);

        $response->assertCreated();
        $item = $response->json('data');

        $this->assertSame(
            [
                'alt_text', 'created_at', 'description', 'disk', 'filename',
                'formatted_size', 'id', 'is_favorite', 'is_image', 'is_pdf',
                'is_video', 'mime_type', 'original_name', 'path', 'size',
                'updated_at', 'uploaded_by', 'uploader', 'url',
            ],
            $this->sortedKeys($item),
        );
    }

    public function test_admin_media_file_show_wire_shape(): void
    {
        $file = MediaFile::factory()->create(['uploaded_by' => $this->admin->id]);

        $response = $this->getJson("/api/v1/admin/media-files/{$file->id}");

        $response->assertOk();
        $item = $response->json('data');

        $this->assertSame(
            [
                'alt_text', 'created_at', 'description', 'disk', 'filename',
                'formatted_size', 'id', 'is_favorite', 'is_image', 'is_pdf',
                'is_video', 'mime_type', 'original_name', 'path', 'size',
                'updated_at', 'uploaded_by', 'uploader', 'url',
            ],
            $this->sortedKeys($item),
        );
    }

    public function test_admin_media_file_update_wire_shape(): void
    {
        $file = MediaFile::factory()->create(['uploaded_by' => $this->admin->id]);

        $response = $this->patchJson("/api/v1/admin/media-files/{$file->id}", [
            'alt_text' => 'Updated alt',
        ]);

        $response->assertOk();
        $item = $response->json('data');

        $this->assertSame(
            [
                'alt_text', 'created_at', 'description', 'disk', 'filename',
                'formatted_size', 'id', 'is_favorite', 'is_image', 'is_pdf',
                'is_video', 'mime_type', 'original_name', 'path', 'size',
                'updated_at', 'uploaded_by', 'uploader', 'url',
            ],
            $this->sortedKeys($item),
        );
        $this->assertSame('Updated alt', $item['alt_text']);
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
