<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * AC-008 guard (spec-feature-editor-align-and-block-move v1.1): the editor's
 * text-align styles must survive the purifier on save. Characterization test —
 * expected GREEN on first run. A failure here means config/purifier.php
 * CSS.AllowedProperties regressed; escalate instead of weakening assertions.
 * Broader markup round-trip coverage lives in WpEditorContentPersistenceTest.
 */
class AdminPostContentSanitizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_text_align_styles_survive_post_save_round_trip(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $this->actingAs($admin, 'sanctum');

        $content = '<p style="text-align:justify">Justified paragraph.</p>'
            .'<h2 style="text-align:center">Centered heading</h2>'
            .'<table><tbody><tr><td style="text-align:right">Right cell</td></tr></tbody></table>';

        $this->postJson('/api/v1/admin/posts', [
            'title' => 'Text Align Retention',
            'slug' => 'text-align-retention',
            'content' => $content,
            'status' => 'draft',
            'type_category' => 'berita',
            'author_id' => $admin->id,
        ])->assertCreated();

        $post = Post::query()->where('slug', 'text-align-retention')->firstOrFail();

        $this->assertStringContainsString('text-align:justify', $post->content);
        $this->assertStringContainsString('text-align:center', $post->content);
        $this->assertStringContainsString('text-align:right', $post->content);
    }
}
