<?php

namespace Tests\Feature;

use App\Models\Post;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Pins the pdf embed marker backfill (spec spec-feature-pdf-viewer-toggle
 * §3.2 REQ-006, clarify DEC-1: ships as an auto-run release migration).
 *
 * The migration strips the exact redundant marker ` data-pdf-embed="1"`
 * inside div.wp-attachment start tags only; explicit "0" values, marker-like
 * link text, non-attachment markup, and pages-vs-posts coverage are asserted
 * byte-exactly. A second run is a no-op.
 */
class PdfEmbedBackfillMigrationTest extends TestCase
{
    use RefreshDatabase;

    private function runBackfill(): void
    {
        $migration = require database_path('migrations/2026_09_25_000002_backfill_strip_redundant_pdf_embed_markers.php');
        \assert($migration instanceof Migration);
        $migration->up();
    }

    public function test_backfill_strips_redundant_markers_and_preserves_hostile_content(): void
    {
        $stampedPost = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<p>Lampiran:</p><div class="wp-attachment" data-pdf-embed="1" data-file-name="sop.pdf" data-file-mime="application/pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>',
        ]);
        $explicitCard = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div class="wp-attachment" data-pdf-embed="0" data-file-name="kartu.pdf" data-file-mime="application/pdf"><a href="/storage/attachments/kartu.pdf">kartu.pdf</a></div>',
        ]);
        $markerInLinkText = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div class="wp-attachment" data-file-name="x.pdf"><a href="/storage/attachments/x.pdf">data-pdf-embed="1"</a></div>',
        ]);
        $markerInForeignDiv = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div class="some-box" data-pdf-embed="1"><a href="/storage/attachments/y.pdf">y.pdf</a></div>',
        ]);
        $stampedPage = Post::factory()->create([
            'post_type' => 'page',
            'content' => '<div class="wp-attachment" data-pdf-embed="1" data-file-name="profil.pdf"><a href="/storage/attachments/profil.pdf">profil.pdf</a></div>',
        ]);

        // The create pipeline may normalize whitespace; snapshot what is
        // actually stored so preserved rows are proven byte-identical across
        // the backfill itself.
        $contentOf = fn (string $id): string => (string) DB::table('posts')->where('id', $id)->value('content');
        $before = array_map($contentOf, [
            'stamped' => $stampedPost->id,
            'card' => $explicitCard->id,
            'linkText' => $markerInLinkText->id,
            'foreign' => $markerInForeignDiv->id,
            'page' => $stampedPage->id,
        ]);

        $this->runBackfill();

        // Preserved rows: byte-identical across the backfill.
        $this->assertSame($before['card'], $contentOf((string) $explicitCard->id));
        $this->assertSame($before['linkText'], $contentOf((string) $markerInLinkText->id));
        $this->assertSame($before['foreign'], $contentOf((string) $markerInForeignDiv->id));
        $this->assertStringContainsString('data-pdf-embed="0"', $before['card']);

        // Stripped rows: marker gone, everything else intact (whitespace from
        // the create pipeline is irrelevant to the comparison).
        $normalize = fn (string $html): string => (string) preg_replace('/>\s+</', '><', $html);
        $this->assertSame(
            $normalize('<p>Lampiran:</p><div class="wp-attachment" data-file-name="sop.pdf" data-file-mime="application/pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>'),
            $normalize($contentOf((string) $stampedPost->id)),
        );
        $this->assertSame(
            $normalize('<div class="wp-attachment" data-file-name="profil.pdf"><a href="/storage/attachments/profil.pdf">profil.pdf</a></div>'),
            $normalize($contentOf((string) $stampedPage->id)),
        );
    }

    public function test_backfill_is_idempotent(): void
    {
        $stamped = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div class="wp-attachment" data-pdf-embed="1" data-file-name="sop.pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>',
        ]);

        $this->runBackfill();
        $once = (string) DB::table('posts')->where('id', $stamped->id)->value('content');

        $this->runBackfill();

        $this->assertSame($once, (string) DB::table('posts')->where('id', $stamped->id)->value('content'));
        $this->assertStringNotContainsString('data-pdf-embed', $once);
    }

    public function test_strip_redundant_markers_handles_class_and_ordering_variants(): void
    {
        $migration = require database_path('migrations/2026_09_25_000002_backfill_strip_redundant_pdf_embed_markers.php');

        // Extra classes before/after wp-attachment still match the start tag.
        $this->assertSame(
            '<div class="wp-attachment align-wide">',
            $migration::stripRedundantMarkers('<div class="wp-attachment align-wide" data-pdf-embed="1">'),
        );
        // Marker sitting after other attributes.
        $this->assertSame(
            '<div class="wp-attachment" data-file-name="a.pdf">',
            $migration::stripRedundantMarkers('<div class="wp-attachment" data-file-name="a.pdf" data-pdf-embed="1">'),
        );
    }
}
