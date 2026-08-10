<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class MediaFileReplaceAuthzTest extends TestCase
{
    use RefreshDatabase;

    private const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

    public function test_staff_cannot_replace_another_users_file(): void
    {
        $admin = User::factory()->admin()->create();
        $staff = User::factory()->staff()->create();

        $media = MediaFile::factory()->create(['uploaded_by' => $admin->id]);

        $file = UploadedFile::fake()->createWithContent('replacement.png', base64_decode(self::PNG_1PX));

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                'file' => $file,
            ])
            ->assertForbidden();
    }

    public function test_staff_cannot_rename_another_users_file(): void
    {
        $admin = User::factory()->admin()->create();
        $staff = User::factory()->staff()->create();

        $media = MediaFile::factory()->create(['uploaded_by' => $admin->id]);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/admin/media-files/{$media->id}/rename", [
                'filename' => 'hijacked',
            ])
            ->assertForbidden();
    }

    public function test_owner_can_replace_own_file(): void
    {
        $staff = User::factory()->staff()->create();

        $media = MediaFile::factory()->create(['uploaded_by' => $staff->id]);

        $file = UploadedFile::fake()->createWithContent('replacement.png', base64_decode(self::PNG_1PX));

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/admin/media-files/{$media->id}/replace", [
                'file' => $file,
            ])
            ->assertOk();
    }
}
