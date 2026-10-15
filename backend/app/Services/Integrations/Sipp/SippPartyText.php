<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

/**
 * Normalizes the party/defendant text SIPP hands us.
 *
 * The JSON API returns markup in `pihak` — `<br />` between defendants, plus
 * the occasional entity — and the HTML scraper's cells carry entities too.
 * Stored verbatim, that markup reaches the public site, where React escapes
 * text children and the tags render as literal characters on the schedule
 * cards. Normalize once, at the ingest boundary, rather than making every
 * consumer (public API, admin SPA, `LIKE` search, the push payload) defend
 * against it.
 */
final class SippPartyText
{
    /**
     * Convert SIPP party markup into display-ready plain text.
     *
     * Line breaks survive as "\n" so the detail dialog can show one defendant
     * per line (`white-space: pre-line`); every other tag is stripped and
     * entities are decoded. Returns null when nothing readable is left, so the
     * UI keeps its "belum tersedia" empty state instead of rendering a blank
     * box.
     */
    public static function normalize(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        // Line breaks first, so a list of defendants stays a list. The pattern
        // covers <br>, <br/>, <br />, <br class="…"> and uppercase variants.
        $text = (string) preg_replace('/<br\b[^>]*>/i', "\n", $value);
        $text = strip_tags($text);
        $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');

        // &nbsp; decodes to U+00A0, which trim() and font rendering treat
        // differently from a real space.
        $text = (string) preg_replace('/\x{00A0}/u', ' ', $text);
        $text = (string) preg_replace('/[ \t]+/u', ' ', $text);
        $text = (string) preg_replace('/ *\n */u', "\n", $text);
        $text = (string) preg_replace('/\n{2,}/u', "\n", $text);
        $text = trim($text);

        return $text === '' ? null : $text;
    }
}
