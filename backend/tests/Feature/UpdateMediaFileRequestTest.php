<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UpdateMediaFileRequestTest extends TestCase
{
    use RefreshDatabase;

    public function test_alt_text_max_255_characters(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $mediaFile = MediaFile::factory()->create();

        $this->actingAs($admin)
            ->patchJson("/api/v1/admin/media-files/{$mediaFile->id}", [
                'alt_text' => str_repeat('a', 256),
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['alt_text']);
    }

    public function test_description_is_nullable(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $mediaFile = MediaFile::factory()->create();

        $this->actingAs($admin)
            ->patchJson("/api/v1/admin/media-files/{$mediaFile->id}", [
                'description' => null,
            ])
            ->assertStatus(200);
    }
}
