<?php

namespace App\Support;

use App\Support\Net\SafeOutboundUrl;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Fire-and-forget liveness pings for cron jobs and failure paths. A heartbeat
 * outage must never fail the operation it observes: every failure path is
 * fail-soft. Null/blank URLs are a no-op, so the feature is opt-in per env.
 *
 * Failures ping "{url}/fail" (healthchecks.io-compatible convention). Targets
 * must be public HTTPS endpoints — SafeOutboundUrl rejects private/loopback
 * hosts and blocks redirects, same policy as the integration fetches.
 */
final class Heartbeat
{
    public static function ping(?string $url, bool $ok = true): void
    {
        if (blank($url)) {
            return;
        }

        $target = $ok ? $url : rtrim((string) $url, '/').'/fail';

        try {
            Http::withOptions(SafeOutboundUrl::fetchOptions($target))
                ->timeout(10)
                ->get($target);
        } catch (\Throwable $exception) {
            Log::warning('Heartbeat ping failed.', ['error' => $exception->getMessage()]);
        }
    }
}
