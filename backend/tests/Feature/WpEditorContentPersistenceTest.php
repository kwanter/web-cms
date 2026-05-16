<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class WpEditorContentPersistenceTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');

        $this->admin = User::factory()->create([
            'role' => 'admin_it',
        ]);
    }

    public function test_wp_editor_table_and_gallery_markup_survives_post_save(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $content = '<h2>Heading Two</h2><p>Intro paragraph.</p><h3>Heading Three</h3><figure class="wp-block-gallery columns-3"><figure class="wp-block-image"><img class="aligncenter" src="/storage/posts/editor/example.jpg" alt="Example" title="Example title" width="640" height="480" /></figure><figcaption>Caption</figcaption></figure><table class="wp-block-table is-style-stripes" width="100%"><caption>Data perkara</caption><thead><tr><th colspan="2" rowspan="1" width="50%" style="text-align:center;background-color:#f1f5f9">Header</th></tr></thead><tbody><tr><td rowspan="2" style="text-align:right;background-color:#fef9c3">Cell A</td><td>Cell B</td></tr></tbody></table><script>alert("x")</script><img src="javascript:alert(1)" onerror="alert(1)" />';

        $response = $this->postJson('/api/v1/admin/posts', [
            'title' => 'WP Editor Content',
            'slug' => 'wp-editor-content',
            'content' => $content,
            'status' => 'draft',
            'type_category' => 'berita',
            'author_id' => $this->admin->id,
        ]);

        $response->assertCreated();

        $post = Post::query()->where('slug', 'wp-editor-content')->firstOrFail();

        $this->assertStringContainsString('<h2>Heading Two</h2>', $post->content);
        $this->assertStringContainsString('<h3>Heading Three</h3>', $post->content);
        $this->assertStringContainsString('<figure', $post->content);
        $this->assertStringContainsString('wp-block-gallery', $post->content);
        $this->assertStringContainsString('<img', $post->content);
        $this->assertStringContainsString('<table', $post->content);
        $this->assertStringContainsString('width="100%"', $post->content);
        $this->assertStringContainsString('<caption>Data perkara</caption>', $post->content);
        $this->assertStringContainsString('<thead', $post->content);
        $this->assertStringContainsString('colspan="2"', $post->content);
        $this->assertStringContainsString('rowspan="2"', $post->content);
        $this->assertStringContainsString('background-color:#fef9c3', $post->content);
        $this->assertStringContainsString('text-align:right', $post->content);
        $this->assertStringNotContainsString('<script', $post->content);
        $this->assertStringNotContainsString('onerror', $post->content);
        $this->assertStringNotContainsString('src="javascript:', $post->content);
    }

    public function test_wp_editor_image_upload_creates_media_file_library_record(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        $file = UploadedFile::fake()->image('court-photo.jpg');

        $response = $this->postJson('/api/v1/admin/uploads/image', [
            'file' => $file,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.original_name', 'court-photo.jpg')
            ->assertJsonPath('data.mime_type', 'image/jpeg')
            ->assertJsonPath('data.is_image', true);

        $mediaFile = MediaFile::query()->where('original_name', 'court-photo.jpg')->firstOrFail();

        Storage::disk('public')->assertExists($mediaFile->path);
        $this->assertSame($mediaFile->url, $response->json('data.url'));
    }
}
