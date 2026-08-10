<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class GalleryUploadSecurityTest extends TestCase
{
    use RefreshDatabase;

    private const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

    public function test_gallery_store_rejects_svg(): void
    {
        $admin = User::factory()->admin()->create();
        $file = UploadedFile::fake()->createWithContent('evil.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/gallery', [
                'title' => 'SVG Attack',
                'media_type' => 'image',
                'is_active' => true,
                'file' => $file,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');
    }

    public function test_gallery_store_rejects_php_payload(): void
    {
        $admin = User::factory()->admin()->create();
        $file = UploadedFile::fake()->createWithContent('shell.php', '<?php echo "pwned"; ?>');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/gallery', [
                'title' => 'PHP Attack',
                'media_type' => 'image',
                'is_active' => true,
                'file' => $file,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');
    }

    public function test_gallery_store_accepts_real_png(): void
    {
        $admin = User::factory()->admin()->create();
        $file = UploadedFile::fake()->createWithContent('ok.png', base64_decode(self::PNG_1PX));

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/gallery', [
                'title' => 'PNG OK',
                'media_type' => 'image',
                'is_active' => true,
                'file' => $file,
            ])
            ->assertCreated();
    }
}
