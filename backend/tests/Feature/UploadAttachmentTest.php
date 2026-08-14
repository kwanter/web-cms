<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class UploadAttachmentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_attachment_upload_records_media_file(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
            'file' => UploadedFile::fake()->create('dokumen.pdf', 512, 'application/pdf'),
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'dokumen.pdf')
            ->assertJsonPath('data.mime_type', 'application/pdf');

        $url = $response->json('data.url');
        $this->assertStringStartsWith('/storage/attachments/', $url);

        $mediaFile = MediaFile::query()->latest('id')->firstOrFail();
        $this->assertSame('attachments', dirname($mediaFile->path));
        $this->assertSame('public', $mediaFile->disk);
        $this->assertSame($user->id, $mediaFile->uploaded_by);
        Storage::disk('public')->assertExists($mediaFile->path);
    }

    public function test_attachment_upload_rejects_non_allowlisted_mime(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/admin/uploads/attachment', [
            'file' => UploadedFile::fake()->create('evil.html', 512, 'text/html'),
        ])->assertUnprocessable();
    }
}
