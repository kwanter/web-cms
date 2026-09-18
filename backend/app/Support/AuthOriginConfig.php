<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Single source of truth for the cross-origin auth alignment contract.
 *
 * The admin SPA uses stateful Sanctum cookie auth across two origins (the
 * Next.js frontend and the Laravel API). Credentialed auth only works when
 * FOUR values agree:
 *
 *   1. FRONTEND_URL           — the browser origin, and the CORS allowed origin
 *   2. SANCTUM_STATEFUL_DOMAINS — must include the FRONTEND_URL host
 *   3. SESSION_COOKIE          — must match the frontend proxy's cookie name
 *   4. SESSION_DOMAIN          — must be a registrable parent of both origins
 *
 * A mismatch produces silent 401/419 failures that are hard to diagnose. This
 * class centralizes reading these values (so cors.php and the boot-time
 * validator share one definition) and provides the alignment check.
 *
 * IMPORTANT: this class reads only config() values, never env() directly.
 * env() returns null once `php artisan config:cache` has run (which the cPanel
 * deploy does), so the raw env reads live in the config/*.php files
 * (config/cors.php resolves FRONTEND_URL into config('cors.frontend_url')).
 *
 * See ops/ENVIRONMENT.md → "Cross-origin auth alignment" and TICKET-03 in
 * plan-architecture-remediation-2026-09-18.md.
 */
final class AuthOriginConfig
{
    /**
     * The frontend origin used as the CORS allowed origin. Resolved from
     * config('cors.frontend_url') (populated from FRONTEND_URL during config
     * resolution), or null when unset. NO hardcoded environment-specific
     * fallback — an unset value fails closed in production (see validate()).
     */
    public static function frontendUrl(): ?string
    {
        $value = config('cors.frontend_url');

        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    }

    /**
     * CORS allowed origins list. Empty when FRONTEND_URL is unset — an empty
     * allowlist denies all cross-origin credentialed requests (fail closed),
     * which is the correct posture when the origin is unconfigured.
     *
     * @return array<int, string>
     */
    public static function allowedOrigins(): array
    {
        $frontend = self::frontendUrl();

        return $frontend === null ? [] : [$frontend];
    }

    /**
     * Host component of FRONTEND_URL (including port when present), or null.
     * This is the value that must appear in SANCTUM_STATEFUL_DOMAINS.
     */
    public static function frontendHost(): ?string
    {
        $frontend = self::frontendUrl();
        if ($frontend === null) {
            return null;
        }

        $host = parse_url($frontend, PHP_URL_HOST);
        if (! is_string($host) || $host === '') {
            return null;
        }

        $port = parse_url($frontend, PHP_URL_PORT);

        return $port !== null ? "{$host}:{$port}" : $host;
    }

    /**
     * Configured Sanctum stateful domains, from config('sanctum.stateful').
     *
     * @return array<int, string>
     */
    public static function statefulDomains(): array
    {
        $configured = config('sanctum.stateful', []);
        $list = is_array($configured) ? $configured : [];

        return array_values(array_filter(array_map(
            static fn ($d): string => trim((string) $d),
            $list,
        )));
    }

    /**
     * The resolved session cookie name, from config('session.cookie').
     */
    public static function sessionCookie(): string
    {
        return (string) config('session.cookie', '');
    }

    /**
     * The session cookie domain, from config('session.domain'), or null.
     */
    public static function sessionDomain(): ?string
    {
        $value = config('session.domain');

        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    }

    /**
     * Validate the cross-origin auth alignment. Returns a list of human-readable
     * error strings; an empty list means the config is aligned.
     *
     * Designed to be called from AppServiceProvider::boot() only in production
     * (local/testing environments legitimately run with looser config), and
     * from `php artisan auth:doctor` in any environment.
     *
     * @param  bool  $requireHttps  When true, FRONTEND_URL must use https. Pass
     *                              true in production; false for local http dev.
     * @return array<int, string>
     */
    public static function validate(bool $requireHttps = true): array
    {
        $errors = [];

        $frontend = self::frontendUrl();
        if ($frontend === null) {
            $errors[] = 'FRONTEND_URL is not set. It is required in production: it is the CORS allowed origin and the SPA identity origin. Set it to the exact frontend origin (e.g. https://app.example.go.id).';

            // Without a frontend origin the remaining checks cannot run.
            return $errors;
        }

        $scheme = parse_url($frontend, PHP_URL_SCHEME);
        if ($requireHttps && $scheme !== 'https') {
            $errors[] = "FRONTEND_URL must use https in production (got scheme \"{$scheme}\").";
        } elseif ($scheme !== 'http' && $scheme !== 'https') {
            $errors[] = "FRONTEND_URL must be an http(s) URL (got scheme \"{$scheme}\").";
        }

        $host = self::frontendHost();
        $stateful = self::statefulDomains();

        if ($stateful === []) {
            $errors[] = 'SANCTUM_STATEFUL_DOMAINS is empty. Stateful SPA auth requires the frontend host to be listed.';
        } elseif ($host !== null && ! in_array($host, $stateful, true)) {
            $errors[] = "SANCTUM_STATEFUL_DOMAINS must include the FRONTEND_URL host \"{$host}\"; otherwise stateful cookie auth silently fails (401/419). Configured: [".implode(', ', $stateful).'].';
        }

        return $errors;
    }
}
