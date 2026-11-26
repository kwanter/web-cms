<?php

namespace App\Support;

use Illuminate\Validation\ValidationException;

/**
 * Validation for external URLs that arrive from third-party data (RSS feeds,
 * integrations) or admin link settings before they are stored and later
 * rendered as hrefs.
 */
class ExternalLink
{
    public const LINK_MAP_SETTING_KEYS = [
        'social_links',
        'footer_links',
        'footer_aph_links',
        'footer_layanan_links',
        'sidebar_links',
    ];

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

    /**
     * Allow only absolute http(s) URLs or safe single-slash site-relative paths.
     */
    public static function isSafeHref(?string $raw, bool $allowEmpty = true): bool
    {
        $trimmed = trim((string) $raw);
        if ($trimmed === '') {
            return $allowEmpty;
        }

        if (preg_match('/[\x00-\x1F\x7F\\\\]/', $trimmed) === 1) {
            return false;
        }

        if (str_starts_with($trimmed, '/')) {
            return ! str_starts_with($trimmed, '//');
        }

        return self::normalizeHttpUrl($trimmed) !== null;
    }

    /**
     * Validate link-map and URL setting values across both API and Filament saves.
     *
     * @throws ValidationException
     */
    public static function validateLinkSettingValue(string $key, mixed $value): void
    {
        if ($key === 'survey_form_url') {
            if ($value !== null && (! is_string($value) || ! self::isSafeHref($value))) {
                throw ValidationException::withMessages([$key => 'URL must use http://, https://, or a safe relative path starting with /.']);
            }

            return;
        }

        if (! in_array($key, self::LINK_MAP_SETTING_KEYS, true) || $value === null || $value === '') {
            return;
        }

        $decoded = is_string($value) ? json_decode($value, true) : $value;
        if (! is_array($decoded)) {
            throw ValidationException::withMessages([$key => 'Setting must be a valid link map.']);
        }

        foreach ($decoded as $url) {
            if (! is_string($url) || ! self::isSafeHref($url, allowEmpty: false)) {
                throw ValidationException::withMessages([$key => 'All link URLs must use http://, https://, or a safe relative path starting with /.']);
            }
        }
    }
}
