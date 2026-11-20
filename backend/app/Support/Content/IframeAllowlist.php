<?php

declare(strict_types=1);

namespace App\Support\Content;

/**
 * Builds the HTMLPurifier iframe source allowlist for the post-content profile.
 *
 * Approved embed providers are always allowed. The canonical APP_URL host is
 * always allowed for self-hosted /storage embeds. Loopback hosts are a local
 * development convenience only: production content must never be able to frame
 * a URL on the reader's own machine.
 *
 * Environment is an explicit parameter, not a container lookup: this class is
 * evaluated while config files load, before the container can resolve `app()`.
 */
final class IframeAllowlist
{
    /** @var list<string> */
    private const EMBED_HOSTS = [
        'www\.youtube\.com/embed/',
        'youtube\.com/embed/',
        'www\.youtube-nocookie\.com/embed/',
        'youtube-nocookie\.com/embed/',
        'player\.vimeo\.com/video/',
    ];

    public static function regexp(bool $allowLoopback, ?string $appUrl = null): string
    {
        $alternatives = self::EMBED_HOSTS;

        if ($allowLoopback) {
            $alternatives[] = '(?:localhost|127\.0\.0\.1):[0-9]+/storage/';
        }

        $appHost = (string) parse_url($appUrl ?? (string) env('APP_URL', 'http://localhost'), PHP_URL_HOST);
        $alternatives[] = preg_quote($appHost, '%').'(?::[0-9]+)?/storage/';

        return '%^(https?://|//)('.implode('|', $alternatives).')%';
    }
}
