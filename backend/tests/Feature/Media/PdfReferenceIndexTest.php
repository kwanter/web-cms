<?php

declare(strict_types=1);

namespace Tests\Feature\Media;

use App\Models\Post;
use App\Models\PostPdfReference;
use App\Support\Media\PdfPublicationAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class PdfReferenceIndexTest extends TestCase
{
    use RefreshDatabase;

    private function publishedPost(string $content): Post
    {
        return Post::factory()->create([
            'content' => $content,
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now(),
        ]);
    }

    public function test_saving_a_post_indexes_its_pdf_anchors(): void
    {
        $post = $this->publishedPost('<p><a href="/storage/attachments/a.pdf">A</a></p>');

        $this->assertDatabaseHas('post_pdf_references', [
            'post_id' => $post->id,
            'path' => 'attachments/a.pdf',
        ]);
        $this->assertTrue(app(PdfPublicationAccess::class)->allows('attachments/a.pdf'));
    }

    public function test_unpublishing_and_deleting_remove_access(): void
    {
        $post = $this->publishedPost('<p><a href="/storage/attachments/a.pdf">A</a></p>');

        $post->update(['status' => 'draft']);
        $this->assertFalse(app(PdfPublicationAccess::class)->allows('attachments/a.pdf'));

        $post->update(['status' => 'published']);
        $this->assertTrue(app(PdfPublicationAccess::class)->allows('attachments/a.pdf'));

        $post->delete();
        $this->assertFalse(app(PdfPublicationAccess::class)->allows('attachments/a.pdf'));
        $this->assertDatabaseMissing('post_pdf_references', ['post_id' => $post->id]);
    }

    public function test_deploy_migration_backfills_existing_rows(): void
    {
        $post = $this->publishedPost('<p><a href="/storage/attachments/a.pdf">A</a></p>');
        PostPdfReference::query()->delete();
        $this->assertDatabaseCount('post_pdf_references', 0);

        $migration = require database_path('migrations/2026_11_20_000002_backfill_post_pdf_references.php');
        $migration->up();
        $migration->up();

        $this->assertSame(
            1,
            PostPdfReference::query()
                ->where('post_id', $post->id)
                ->where('path', 'attachments/a.pdf')
                ->count(),
        );
    }

    public function test_content_change_replaces_references(): void
    {
        $post = $this->publishedPost('<p><a href="/storage/attachments/a.pdf">A</a></p>');

        $post->update(['content' => '<p><a href="/storage/attachments/b.pdf">B</a></p>']);

        $this->assertDatabaseMissing('post_pdf_references', [
            'post_id' => $post->id,
            'path' => 'attachments/a.pdf',
        ]);
        $this->assertTrue(app(PdfPublicationAccess::class)->allows('attachments/b.pdf'));
    }
}
