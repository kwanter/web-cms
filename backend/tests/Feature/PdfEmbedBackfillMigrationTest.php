<?php

namespace Tests\Feature;

use App\Models\Post;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

/**
 * Pins the pdf embed marker backfill (spec spec-feature-pdf-viewer-toggle
 * §3.2 REQ-006, clarify DEC-1: ships as an auto-run release migration).
 *
 * The migration strips the exact redundant marker ` data-pdf-embed="1"`
 * inside div.wp-attachment start tags only; explicit "0" values, marker-like
 * link text, non-attachment markup, and pages-vs-posts coverage are asserted
 * byte-exactly. A second run is a no-op.
 *
 * The corrective pass (plan plan-refactor-pdf-viewer-toggle-v1.1 REQ-001/
 * REQ-004) additionally covers soft-deleted rows and marker-before-class
 * attribute order, and pins the Option-A read-only count seam plus its
 * pre-mutation deploy-log line (DEC-A1..A3).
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

    private function correctiveMigration(): Migration
    {
        $migration = require database_path('migrations/2026_09_25_000003_backfill_remaining_pdf_embed_markers.php');
        \assert($migration instanceof Migration);

        return $migration;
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

    /**
     * The corrective pass (plan v1.1 REQ-001) must reach rows the original
     * Eloquent-scoped migration skipped (soft-deleted rows, marker written
     * before the class token) while the Option-A count seam stays read-only
     * and logs the pre-mutation count once per run (DEC-A1..A3).
     */
    public function test_corrective_pass_covers_soft_deleted_rows_and_pins_count_seam(): void
    {
        $softDeleted = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div class="wp-attachment" data-pdf-embed="1" data-file-name="arsip.pdf"><a href="/storage/attachments/arsip.pdf">arsip.pdf</a></div>',
        ]);
        $softDeleted->delete();
        $markerBeforeClass = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div data-pdf-embed="1" class="wp-attachment" data-file-name="z.pdf"><a href="/storage/attachments/z.pdf">z.pdf</a></div>',
        ]);
        $cardBeforeClass = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div data-pdf-embed="0" class="wp-attachment" data-file-name="k.pdf"><a href="/storage/attachments/k.pdf">k.pdf</a></div>',
        ]);
        $markerInLinkText = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div class="wp-attachment" data-file-name="x.pdf"><a href="/storage/attachments/x.pdf">data-pdf-embed="1"</a></div>',
        ]);
        $markerInForeignDiv = Post::factory()->create([
            'post_type' => 'post',
            'content' => '<div class="some-box" data-pdf-embed="1"><a href="/storage/attachments/y.pdf">y.pdf</a></div>',
        ]);

        $contentOf = fn (string $id): string => (string) DB::table('posts')->where('id', $id)->value('content');
        $before = array_map($contentOf, [
            'softDeleted' => $softDeleted->id,
            'markerFirst' => $markerBeforeClass->id,
            'cardFirst' => $cardBeforeClass->id,
            'linkText' => $markerInLinkText->id,
            'foreign' => $markerInForeignDiv->id,
        ]);

        // The original migration alone must NOT fix these rows; it is the
        // reason the corrective pass exists (plan v1.1 CON-002).
        $this->runBackfill();
        $this->assertSame($before['softDeleted'], $contentOf((string) $softDeleted->id));
        $this->assertSame($before['markerFirst'], $contentOf((string) $markerBeforeClass->id));

        $migration = $this->correctiveMigration();

        // Option-A count seam: read-only (DEC-A2) — eligible rows are the
        // soft-deleted row plus the marker-first row, nothing else.
        $beforeCount = $migration->eligibleCount();
        $this->assertSame(2, $beforeCount);
        $this->assertSame($before['softDeleted'], $contentOf((string) $softDeleted->id), 'eligibleCount() must not mutate rows');
        $this->assertSame($before['markerFirst'], $contentOf((string) $markerBeforeClass->id), 'eligibleCount() must not mutate rows');

        // DEC-A3: up() logs the pre-mutation eligible count once.
        Log::shouldReceive('info')->once()->with(\Mockery::capture($firstLog));
        $migration->up();
        $this->assertStringContainsString('eligible rows to strip = 2', (string) $firstLog);

        // Soft-deleted and marker-first rows are stripped...
        $normalize = fn (string $html): string => (string) preg_replace('/>\s+</', '><', $html);
        $this->assertSame(
            $normalize('<div class="wp-attachment" data-file-name="arsip.pdf"><a href="/storage/attachments/arsip.pdf">arsip.pdf</a></div>'),
            $normalize($contentOf((string) $softDeleted->id)),
        );
        $this->assertSame(
            $normalize('<div class="wp-attachment" data-file-name="z.pdf"><a href="/storage/attachments/z.pdf">z.pdf</a></div>'),
            $normalize($contentOf((string) $markerBeforeClass->id)),
        );

        // ...while explicit "0" (any attribute order), marker-like link text,
        // and foreign divs stay byte-identical.
        $this->assertSame($before['cardFirst'], $contentOf((string) $cardBeforeClass->id));
        $this->assertSame($before['linkText'], $contentOf((string) $markerInLinkText->id));
        $this->assertSame($before['foreign'], $contentOf((string) $markerInForeignDiv->id));

        // Idempotent: second run logs a zero count and changes nothing.
        $afterFirst = array_map($contentOf, [
            'softDeleted' => $softDeleted->id,
            'markerFirst' => $markerBeforeClass->id,
        ]);
        $this->assertSame(0, $migration->eligibleCount());

        Log::shouldReceive('info')->once()->with(\Mockery::capture($secondLog));
        $migration->up();
        $this->assertStringContainsString('eligible rows to strip = 0', (string) $secondLog);
        $this->assertSame($afterFirst['softDeleted'], $contentOf((string) $softDeleted->id));
        $this->assertSame($afterFirst['markerFirst'], $contentOf((string) $markerBeforeClass->id));
    }

    /**
     * The corrective strip must keep the original migration's
     * case-insensitive token semantics (plan v1.1 REQ-001: attribute-order
     * and casing variants the original regex matched must stay covered).
     */
    public function test_corrective_strip_redundant_markers_matches_original_token_semantics(): void
    {
        $migration = $this->correctiveMigration();

        // Extra classes and marker-last still match.
        $this->assertSame(
            '<div class="wp-attachment align-wide">',
            $migration::stripRedundantMarkers('<div class="wp-attachment align-wide" data-pdf-embed="1">'),
        );
        $this->assertSame(
            '<div class="wp-attachment" data-file-name="a.pdf">',
            $migration::stripRedundantMarkers('<div class="wp-attachment" data-file-name="a.pdf" data-pdf-embed="1">'),
        );
        // Casing variant on the token or the marker attribute.
        $this->assertSame(
            '<div class="WP-Attachment" data-file-name="b.pdf">',
            $migration::stripRedundantMarkers('<div class="WP-Attachment" data-file-name="b.pdf" DATA-PDF-EMBED="1">'),
        );
        // Token inside a NON-class attribute value does not qualify the tag
        // (review STD-02: the docblock promises div.wp-attachment start tags).
        $this->assertSame(
            '<div data-file-name="wp-attachment.txt" data-pdf-embed="1">',
            $migration::stripRedundantMarkers('<div data-file-name="wp-attachment.txt" data-pdf-embed="1">'),
        );
        // Foreign divs are untouched.
        $this->assertSame(
            '<div class="some-box" data-pdf-embed="1">',
            $migration::stripRedundantMarkers('<div class="some-box" data-pdf-embed="1">'),
        );
    }
}
