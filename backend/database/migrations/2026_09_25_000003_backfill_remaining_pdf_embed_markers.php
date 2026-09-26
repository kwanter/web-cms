<?php

namespace Database\Migrations;

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Corrective pass for the pdf embed marker backfill (spec
 * spec-feature-pdf-viewer-toggle §3.2 REQ-006; remediation plan
 * plan-refactor-pdf-viewer-toggle-v1.1 REQ-001/REQ-004, clarify
 * DEC-A1..DEC-A3).
 *
 * The original migration (2026_09_25_000002) queries through the Eloquent
 * Post model, so its SoftDeletes global scope skipped soft-deleted rows, and
 * its regex only matched markers written after the wp-attachment class
 * token. This pass covers both gaps for databases where the original already
 * ran. It is idempotent and preserves everything else byte-exactly: explicit
 * "0" overrides, marker-like link text, and non-attachment markup.
 *
 * Option A (dry-run count, plan v1.1): eligibleCount() reports how many rows
 * would change without mutating anything, and up() logs that count once
 * before mutating (zero on an idempotent re-run). There is no operational
 * gate: DEC-1 keeps execution automatic and non-interactive.
 */
return new class extends Migration
{
    public function up(): void
    {
        $eligible = $this->eligibleCount();
        Log::info("pdf embed marker backfill: eligible rows to strip = {$eligible}");

        if ($eligible === 0) {
            return;
        }

        // Plain query builder on purpose: no Eloquent global scopes, so
        // soft-deleted rows are covered (plan v1.1 ALT-001).
        $this->scanEligible(function (int $id, string $content): void {
            $stripped = self::stripRedundantMarkers($content);
            if ($stripped !== $content) {
                DB::table('posts')->where('id', $id)->update(['content' => $stripped]);
            }
        });
    }

    /**
     * Read-only reporting seam (plan v1.1 DEC-A2): number of rows whose
     * content this pass would change. Mutates nothing.
     */
    public function eligibleCount(): int
    {
        $count = 0;
        $this->scanEligible(function (int $id, string $content) use (&$count): void {
            if (self::stripRedundantMarkers($content) !== $content) {
                $count++;
            }
        });

        return $count;
    }

    /**
     * Shared scan for rows that may carry an eligible marker (review STD-01):
     * chunkById pages by id ascending on its own, so no explicit orderBy.
     */
    private function scanEligible(\Closure $each): void
    {
        DB::table('posts')
            ->where('content', 'like', '%data-pdf-embed="1"%')
            ->where('content', 'like', '%wp-attachment%')
            ->chunkById(200, function ($rows) use ($each): void {
                foreach ($rows as $row) {
                    $each((int) $row->id, (string) $row->content);
                }
            });
    }

    /**
     * Order-independent variant of the original strip: matches any
     * div start tag whose class attribute carries the wp-attachment token
     * (review STD-02: a token elsewhere in the tag does not qualify). The
     * pattern cannot cross the closing ">" of the tag, and removes only the
     * exact redundant marker attribute.
     */
    public static function stripRedundantMarkers(string $content): string
    {
        return (string) preg_replace_callback(
            '/<div\b[^>]*>/i',
            function (array $matches): string {
                $tag = $matches[0];
                $hasClassToken = (bool) preg_match('/\bclass\s*=\s*["\'][^"\']*\bwp-attachment\b[^"\']*["\']/i', $tag);
                if (! $hasClassToken) {
                    return $tag;
                }

                return (string) preg_replace('/\s+data-pdf-embed="1"/i', '', $tag);
            },
            $content,
        );
    }

    public function down(): void
    {
        // Intentionally empty: content stripping is one-way; see class docblock.
    }
};
