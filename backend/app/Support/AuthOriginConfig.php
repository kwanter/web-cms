<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Single source of truth for the cross-origin auth alignment contract.
 *
 * The admin SPA uses stateful Sanctum cookie auth across two admin origins
 * (the Next.js CMS frontend and the Laravel CMS API). Credentialed auth only
 * works when these values agree:
 *
 *   1. CMS_FRONTEND_URL        — the SPA origin and CORS allowed origin
 *   2. SANCTUM_STATEFUL_DOMAINS — must include the CMS frontend host
 *   3. SESSION_COOKIE          — must match the frontend proxy's cookie name
 *   4. SESSION_DOMAIN          — must cover admin hosts, not public hosts
 *
 * A mismatch produces silent 401/419 failures that are hard to diagnose. This
 * class centralizes reading these values (so cors.php and the boot-time
 * validator share one definition) and provides the alignment check. The public
 * FRONTEND_URL remains separate for canonical and preview-page URLs.
 *
 * IMPORTANT: this class reads only config() values, never env() directly.
 * env() returns null once `php artisan config:cache` has run (which the cPanel
 * deploy does), so the raw env reads live in the config/*.php files
 * (config/cors.php resolves both public FRONTEND_URL and
 * CMS_FRONTEND_URL during config resolution).
 *
 * See ops/ENVIRONMENT.md → "Cross-origin auth alignment" and TICKET-03 in
 * plan-architecture-remediation-2026-09-18.md.
 */
final class AuthOriginConfig
{
    /** Public frontend identity, kept for canonical and preview URLs. */
    public static function frontendUrl(): ?string
    {
        $value = config('cors.frontend_url');

        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    }

    /** CMS SPA origin used by credentialed CORS and Sanctum stateful auth. */
    public static function cmsFrontendUrl(): ?string
    {
        $value = config('cors.cms_frontend_url');

        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    }

    /**
     * CORS allowed origins list. Empty when CMS_FRONTEND_URL is unset — an
     * empty allowlist denies cross-origin credentialed requests (fail closed).
     *
     * @return array<int, string>
     */
    public static function allowedOrigins(): array
    {
        $frontend = self::cmsFrontendUrl();

        return $frontend === null ? [] : [$frontend];
    }

    /**
     * Host component of the public FRONTEND_URL (including port), or null.
     */
    public static function frontendHost(): ?string
    {
        return self::hostFor(self::frontendUrl());
    }

    /**
     * Host component of CMS_FRONTEND_URL (including port), or null. This is
     * the value that must appear in SANCTUM_STATEFUL_DOMAINS.
     */
    public static function cmsFrontendHost(): ?string
    {
        return self::hostFor(self::cmsFrontendUrl());
    }

    /** Host that serves the public Laravel API, from APP_URL. */
    public static function publicApiHost(): ?string
    {
        $appUrl = config('app.url');

        return self::hostnameFor(is_string($appUrl) ? $appUrl : null);
    }

    /**
     * Host that serves the CMS Laravel API, derived from CMS_API_URL in
     * non-local deployments; local loopback uses APP_URL's host.
     */
    public static function cmsApiHost(): ?string
    {
        $cmsHost = self::hostnameFor(self::cmsFrontendUrl());

        if ($cmsHost === null) {
            return null;
        }

        if (in_array($cmsHost, ['localhost', '127.0.0.1', '::1'], true)) {
            return self::publicApiHost() ?? $cmsHost;
        }

        $rawCmsApiUrl = config('services.cms_api_url');

        return self::hostnameFor(is_string($rawCmsApiUrl) ? $rawCmsApiUrl : null);
    }

    /** Host[:port] that serves the CMS Laravel API for Sanctum stateful checks. */
    public static function cmsApiHostWithPort(): ?string
    {
        $cmsHost = self::hostnameFor(self::cmsFrontendUrl());

        if ($cmsHost === null) {
            return null;
        }

        if (in_array($cmsHost, ['localhost', '127.0.0.1', '::1'], true)) {
            $appUrl = config('app.url');

            return self::hostFor(is_string($appUrl) ? $appUrl : null) ?? $cmsHost;
        }

        $rawCmsApiUrl = config('services.cms_api_url');

        return self::hostFor(is_string($rawCmsApiUrl) ? $rawCmsApiUrl : null);
    }

    /** Base registrable site domain derived from configured origins. */
    private static function siteBaseDomain(): ?string
    {
        $cmsHost = self::hostnameFor(self::cmsFrontendUrl());
        if ($cmsHost === null) {
            return null;
        }

        if ($cmsHost === 'localhost' || filter_var($cmsHost, FILTER_VALIDATE_IP) !== false) {
            return $cmsHost;
        }

        $publicHost = self::hostnameFor(self::frontendUrl());
        if ($publicHost !== null && ($cmsHost === $publicHost || str_ends_with($cmsHost, '.'.$publicHost))) {
            return $publicHost;
        }

        $labels = explode('.', $cmsHost);
        if (count($labels) < 3) {
            return $cmsHost;
        }

        $candidate = implode('.', array_slice($labels, 1));
        $candidateLabels = explode('.', $candidate);
        // Never strip a multi-label domain down to a public second-level registry like go.id or co.uk.
        if (count($candidateLabels) === 2
            && strlen($candidateLabels[1]) === 2
            && strlen($candidateLabels[0]) <= 3) {
            return $cmsHost;
        }

        return $candidate;
    }

    /** Explicit origin used by generated office-runner commands, never APP_URL. */
    public static function cmsApiUrl(): string
    {
        $raw = config('services.cms_api_url');
        $error = 'CMS_API_URL must be configured as the clean, isolated CMS API origin.';
        if (! is_string($raw) || ! filter_var(trim($raw), FILTER_VALIDATE_URL)) {
            throw new \InvalidArgumentException($error);
        }
        $parts = parse_url(trim($raw));
        if (! is_array($parts) || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])
            || ! in_array($parts['path'] ?? '', ['', '/'], true)) {
            throw new \InvalidArgumentException($error);
        }
        $host = strtolower($parts['host'] ?? '');
        $scheme = strtolower($parts['scheme'] ?? '');
        $local = app()->environment(['local', 'testing'])
            && in_array($host, ['localhost', '127.0.0.1', '[::1]'], true);
        if ($local) {
            if (! in_array($scheme, ['http', 'https'], true)) {
                throw new \InvalidArgumentException($error);
            }

            return $scheme.'://'.$host.(isset($parts['port']) ? ':'.$parts['port'] : '');
        }

        $baseDomain = self::siteBaseDomain();
        $isSameSiteSubdomain = $baseDomain !== null
            && ! in_array($baseDomain, ['localhost', '127.0.0.1', '::1'], true)
            && self::cookieDomainCoversHost($baseDomain, $host)
            && $host !== $baseDomain;

        if ($scheme !== 'https'
            || in_array($host, ['localhost', '127.0.0.1', '[::1]'], true)
            || $host === self::publicApiHost()
            || $host === self::hostnameFor(self::frontendUrl())
            || $host === self::hostnameFor(self::cmsFrontendUrl())
            || ! $isSameSiteSubdomain) {
            throw new \InvalidArgumentException($error);
        }

        return $scheme.'://'.$host.(isset($parts['port']) ? ':'.$parts['port'] : '');
    }

    private static function hostFor(?string $frontend): ?string
    {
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

    private static function hostnameFor(?string $url): ?string
    {
        if ($url === null) {
            return null;
        }

        $host = parse_url($url, PHP_URL_HOST);

        return is_string($host) && $host !== '' ? strtolower($host) : null;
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

        $publicFrontend = self::frontendUrl();
        if ($publicFrontend === null) {
            $errors[] = 'FRONTEND_URL is not set. It is required for public canonical and preview URLs.';
        } else {
            $publicScheme = parse_url($publicFrontend, PHP_URL_SCHEME);
            if ($requireHttps && $publicScheme !== 'https') {
                $errors[] = "FRONTEND_URL must use https in production (got scheme \"{$publicScheme}\").";
            } elseif ($publicScheme !== 'http' && $publicScheme !== 'https') {
                $errors[] = "FRONTEND_URL must be an http(s) URL (got scheme \"{$publicScheme}\").";
            }
        }

        $cmsFrontend = self::cmsFrontendUrl();
        if ($cmsFrontend === null) {
            $errors[] = 'CMS_FRONTEND_URL is not set. It is required for credentialed CMS SPA authentication.';

            return $errors;
        }

        $scheme = parse_url($cmsFrontend, PHP_URL_SCHEME);
        if ($requireHttps && $scheme !== 'https') {
            $errors[] = "CMS_FRONTEND_URL must use https in production (got scheme \"{$scheme}\").";
        } elseif ($scheme !== 'http' && $scheme !== 'https') {
            $errors[] = "CMS_FRONTEND_URL must be an http(s) URL (got scheme \"{$scheme}\").";
        }

        $path = parse_url($cmsFrontend, PHP_URL_PATH);
        if (($path !== null && $path !== '' && $path !== '/')
            || parse_url($cmsFrontend, PHP_URL_QUERY) !== null
            || parse_url($cmsFrontend, PHP_URL_FRAGMENT) !== null
            || parse_url($cmsFrontend, PHP_URL_USER) !== null
            || parse_url($cmsFrontend, PHP_URL_PASS) !== null) {
            $errors[] = 'CMS_FRONTEND_URL must be an exact origin without path, credentials, query, or fragment.';
        }

        $host = self::cmsFrontendHost();
        if ($host === null) {
            $errors[] = 'CMS_FRONTEND_URL must include a valid host.';

            return $errors;
        }

        if ($requireHttps) {
            $rawCmsApiUrl = config('services.cms_api_url');
            if (! is_string($rawCmsApiUrl) || trim($rawCmsApiUrl) === '') {
                $errors[] = 'CMS_API_URL must be configured as the isolated CMS API origin.';
            } else {
                $apiScheme = strtolower((string) parse_url(trim($rawCmsApiUrl), PHP_URL_SCHEME));
                if ($apiScheme !== 'https') {
                    $errors[] = 'CMS_API_URL must use HTTPS in production.';
                } else {
                    try {
                        self::cmsApiUrl();
                    } catch (\InvalidArgumentException $e) {
                        $errors[] = $e->getMessage();
                    }
                }
            }
        }

        $stateful = self::statefulDomains();
        $cmsApiHostWithPort = self::cmsApiHostWithPort();

        if ($stateful === []) {
            $errors[] = 'SANCTUM_STATEFUL_DOMAINS is empty. Stateful SPA auth requires the CMS frontend host to be listed.';
        } else {
            if (! in_array($host, $stateful, true)) {
                $errors[] = "SANCTUM_STATEFUL_DOMAINS must include the CMS_FRONTEND_URL host \"{$host}\"; otherwise stateful cookie auth silently fails (401/419). Configured: [".implode(', ', $stateful).'].';
            }

            if ($requireHttps && $cmsApiHostWithPort !== null && ! in_array($cmsApiHostWithPort, $stateful, true)) {
                $errors[] = "SANCTUM_STATEFUL_DOMAINS must include the CMS_API_URL host \"{$cmsApiHostWithPort}\"; otherwise stateful cookie auth silently fails (401/419). Configured: [".implode(', ', $stateful).'].';
            }
        }

        if ($requireHttps) {
            $appUrl = config('app.url');
            $publicHosts = array_filter([
                self::frontendHost(),
                self::hostFor(is_string($appUrl) ? $appUrl : null),
            ]);

            foreach ($stateful as $statefulDomain) {
                $statefulHost = preg_replace(
                    '/:\d+$/',
                    '',
                    ltrim($statefulDomain, '*.'),
                ) ?? $statefulDomain;

                foreach ($publicHosts as $publicHost) {
                    $publicHostWithoutPort = preg_replace('/:\d+$/', '', $publicHost) ?? $publicHost;

                    if (self::cookieDomainCoversHost($statefulHost, $publicHostWithoutPort)) {
                        $errors[] = "SANCTUM_STATEFUL_DOMAINS must not include public host \"{$publicHost}\" via \"{$statefulDomain}\".";
                    }
                }
            }
        }

        if (self::sessionCookie() !== 'web-cms-admin-session') {
            $errors[] = 'SESSION_COOKIE must be web-cms-admin-session; custom and legacy cookie names are not accepted.';
        }

        if ($requireHttps) {
            $sessionDomain = self::sessionDomain();
            $normalizedDomain = $sessionDomain === null
                ? null
                : strtolower(ltrim($sessionDomain, '.'));

            if ($normalizedDomain !== null && $normalizedDomain !== '') {
                $cmsApiHost = self::cmsApiHost();
                if ($cmsApiHost !== null && ! self::cookieDomainCoversHost($normalizedDomain, $cmsApiHost)) {
                    $errors[] = "SESSION_DOMAIN must cover CMS_API_URL host \"{$cmsApiHost}\" (or be left empty for host-only cookies).";
                }

                $publicHost = self::hostnameFor($publicFrontend);
                if ($publicHost !== null && self::cookieDomainCoversHost($normalizedDomain, $publicHost)) {
                    $errors[] = "SESSION_DOMAIN must not cover the public FRONTEND_URL host \"{$publicHost}\".";
                }

                $publicApiHost = self::publicApiHost();
                if ($publicApiHost !== null && self::cookieDomainCoversHost($normalizedDomain, $publicApiHost)) {
                    $errors[] = "SESSION_DOMAIN must not cover the public APP_URL host \"{$publicApiHost}\".";
                }
            }
        }

        return $errors;
    }

    private static function cookieDomainCoversHost(string $domain, string $host): bool
    {
        $domain = strtolower($domain);
        $host = strtolower($host);

        return $host === $domain || str_ends_with($host, '.'.$domain);
    }
}
