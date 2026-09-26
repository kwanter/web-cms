<?php

namespace Database\Migrations;

use App\Models\Post;
use Illuminate\Database\Migrations\Migration;

/**
 * Strips the redundant pdf embed insert marker from persisted content (spec
 * spec-feature-pdf-viewer-toggle §3.2 REQ-006; clarify DEC-1: ships as this
 * auto-run release migration, so there is no dry-run gate).
 *
 * Legacy producers stamped ` data-pdf-embed="1"` on every PDF attachment
 * block, which now reads as a "force viewer" override. Removing it lets
 * blocks inherit the document-level pdf_viewer_enabled toggle. The published
 * renderer never consulted the attribute before this feature, so stripping
 * is behavior-neutral (proven by the suite).
 *
 * Only occurrences inside a div.wp-attachment start tag match: the pattern
 * cannot cross the closing ">" of the tag, so marker-like link text,
 * explicit "0" values, and foreign divs are preserved byte-exactly.
 *
 * Idempotent: a second run matches nothing. down() is intentionally empty —
 * the removal is cosmetic; a manual restore SQL lives in the plan's rollback
 * section if ever needed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Post::query()
            ->where('content', 'like', '%data-pdf-embed="1"%')
            ->orderBy('id')
            ->chunkById(200, function ($posts): void {
                foreach ($posts as $post) {
                    $content = (string) $post->content;
                    $stripped = self::stripRedundantMarkers($content);
                    if ($stripped !== $content) {
                        Post::query()->whereKey($post->getKey())->update(['content' => $stripped]);
                    }
                }
            });
    }

    public static function stripRedundantMarkers(string $content): string
    {
        return (string) preg_replace(
            '/(<div\b[^>]*\bwp-attachment\b[^>]*?)\s+data-pdf-embed="1"/i',
            '$1',
            $content,
        );
    }

    public function down(): void
    {
        // Intentionally empty: see class docblock.
    }
};
