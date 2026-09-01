<?php

namespace App\Support;

/**
 * Validation for external URLs that arrive from third-party data (RSS feeds,
 * integrations) before they are stored and later rendered as hrefs.
 */
class ExternalLink
{
    /**
     * Keep $raw only when it parses as an absolute http(s) URL; otherwise
     * return $fallback. Blocks javascript:/data: schemes and hostless
     * inputs (protocol-relative "//host", bare paths) from being stored.
     */
    public static function normalizeHttpUrl(?string $raw, ?string $fallback = null): ?string
    {
        $raw = trim((string) $raw);
        if ($raw === '') {
            return $fallback;
        }

        $scheme = parse_url($raw, PHP_URL_SCHEME);
        $host = parse_url($raw, PHP_URL_HOST);

        if (! in_array(strtolower((string) $scheme), ['http', 'https'], true) || ! $host) {
            return $fallback;
        }

        return $raw;
    }
}
