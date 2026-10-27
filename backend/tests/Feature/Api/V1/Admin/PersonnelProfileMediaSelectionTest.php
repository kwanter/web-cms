<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\PersonnelProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PersonnelProfileMediaSelectionTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_owns_a_copy_of_selected_media_and_preserves_the_original(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
        $file = UploadedFile::fake()->image('portrait.jpg');
        $path = $file->store('media', 'public');
        $media = MediaFile::factory()->create([
            'disk' => 'public', 'path' => $path, 'mime_type' => 'image/jpeg',
            'size' => $file->getSize(), 'original_name' => 'portrait.jpg',
        ]);

        $response = $this->postJson('/api/v1/admin/personnel-profiles', [
            'name' => 'Example', 'category' => 'role_model', 'position' => 'Clerk',
            'period' => '2026', 'media_file_id' => $media->id,
        ])->assertCreated();

        $profile = PersonnelProfile::findOrFail($response->json('data.id'));
        $this->assertNotSame($path, $profile->photo_path);
        Storage::disk('public')->assertExists($profile->photo_path);
        $this->assertSame(Storage::disk('public')->get($path), Storage::disk('public')->get($profile->photo_path));
        $this->deleteJson('/api/v1/admin/personnel-profiles/'.$profile->id)->assertNoContent();
        Storage::disk('public')->assertMissing($profile->photo_path);
        Storage::disk('public')->assertExists($path);
    }

    public function test_rejects_missing_trashed_spoofed_and_oversized_media_without_creating_a_profile(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
        $payload = ['name' => 'Example', 'category' => 'role_model', 'position' => 'Clerk', 'period' => '2026'];
        $this->postJson('/api/v1/admin/personnel-profiles', $payload + ['media_file_id' => 999999])
            ->assertUnprocessable()->assertJsonValidationErrors('media_file_id');

        $file = UploadedFile::fake()->image('portrait.jpg');
        $path = $file->store('media', 'public');
        $media = MediaFile::factory()->create(['disk' => 'public', 'path' => $path, 'mime_type' => 'image/jpeg', 'size' => 1]);
        $media->delete();
        $this->postJson('/api/v1/admin/personnel-profiles', $payload + ['media_file_id' => $media->id])
            ->assertUnprocessable()->assertJsonValidationErrors('media_file_id');
        $media->restore();
        Storage::disk('public')->put($path, '<svg><script>alert(1)</script></svg>');
        $this->postJson('/api/v1/admin/personnel-profiles', $payload + ['media_file_id' => $media->id])
            ->assertUnprocessable()->assertJsonValidationErrors('media_file_id');
        Storage::disk('public')->put($path, file_get_contents($file->getRealPath()).str_repeat('x', 5121 * 1024));
        $this->postJson('/api/v1/admin/personnel-profiles', $payload + ['media_file_id' => $media->id])
            ->assertUnprocessable()->assertJsonValidationErrors('media_file_id');
        $this->assertDatabaseCount('personnel_profiles', 0);
    }

    public function test_rejects_simultaneous_upload_and_media_selection(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
        $this->postJson('/api/v1/admin/personnel-profiles', [
            'name' => 'Example', 'category' => 'change_agent', 'position' => 'Clerk', 'period' => '2026',
            'photo' => UploadedFile::fake()->image('portrait.jpg'), 'media_file_id' => 1,
        ])->assertUnprocessable();
        $this->assertDatabaseCount('personnel_profiles', 0);
    }

    public function test_rejects_a_media_path_that_escapes_public_storage(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
        $media = MediaFile::factory()->create([
            'disk' => 'public', 'path' => '../outside.png', 'mime_type' => 'image/png',
        ]);

        $this->postJson('/api/v1/admin/personnel-profiles', [
            'name' => 'Example', 'category' => 'change_agent', 'position' => 'Clerk', 'period' => '2026',
            'media_file_id' => $media->id,
        ])->assertUnprocessable()->assertJsonValidationErrors('media_file_id');
        $this->assertDatabaseCount('personnel_profiles', 0);
    }

    public function test_replacing_a_profile_photo_preserves_the_library_original(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
        $created = $this->postJson('/api/v1/admin/personnel-profiles', [
            'name' => 'Example', 'category' => 'change_agent', 'position' => 'Clerk', 'period' => '2026',
            'photo' => UploadedFile::fake()->image('original.jpg'),
        ])->assertCreated();
        $profile = PersonnelProfile::findOrFail($created->json('data.id'));
        $oldPath = $profile->photo_path;
        $path = UploadedFile::fake()->image('replacement.png')->store('media', 'public');
        $media = MediaFile::factory()->create(['disk' => 'public', 'path' => $path, 'mime_type' => 'image/png']);

        $this->putJson('/api/v1/admin/personnel-profiles/'.$profile->id, ['media_file_id' => $media->id])->assertOk();
        $profile->refresh();
        Storage::disk('public')->assertMissing($oldPath);
        Storage::disk('public')->assertExists($path);
        Storage::disk('public')->assertExists($profile->photo_path);
        $this->assertNotSame($path, $profile->photo_path);
    }

    public function test_failed_profile_save_removes_the_copy_but_not_the_library_file(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
        $this->postJson('/api/v1/admin/personnel-profiles', [
            'name' => 'Active', 'category' => 'role_model', 'position' => 'Clerk', 'period' => '2026',
            'photo' => UploadedFile::fake()->image('active.jpg'), 'is_active' => true,
        ])->assertCreated();
        $path = UploadedFile::fake()->image('source.jpg')->store('media', 'public');
        $media = MediaFile::factory()->create(['disk' => 'public', 'path' => $path, 'mime_type' => 'image/jpeg']);
        $before = Storage::disk('public')->allFiles('personnel-profiles');

        $this->postJson('/api/v1/admin/personnel-profiles', [
            'name' => 'Duplicate', 'category' => 'role_model', 'position' => 'Clerk', 'period' => '2026',
            'media_file_id' => $media->id, 'is_active' => true,
        ])->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $this->assertSame($before, Storage::disk('public')->allFiles('personnel-profiles'));
        Storage::disk('public')->assertExists($path);
    }
}
