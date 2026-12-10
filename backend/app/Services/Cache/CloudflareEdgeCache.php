<?php

declare(strict_types=1);

namespace App\Services\Cache;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Drops the Cloudflare edge copy of the public API after a content write.
 *
 * `purge_everything` is the only granularity the Free plan offers (prefix purge
 * needs Business, cache tags Enterprise) and the zone serves one small site, so
 * a full purge is cheaper than tracking every query-string variant the API
 * accepts. Failures are logged and swallowed: a CMS save must never fail
 * because the edge is unreachable.
 */
class CloudflareEdgeCache
{
    private const DEBOUNCE_KEY = 'cloudflare:purge:debounce';

    /** Seconds; bulk imports and hourly syncs invalidate many models at once. */
    private const DEBOUNCE_SECONDS = 15;

    public function purge(): void
    {
        $zone = (string) config('services.cloudflare.zone_id', '');
        $token = (string) config('services.cloudflare.api_token', '');

        if (! (bool) config('services.cloudflare.enabled', true) || $zone === '' || $token === '') {
            return;
        }

        // Observers fire inside DB::transaction() on some write paths, so wait
        // for the commit: a rollback must not purge, and the write must not
        // hold a lock across a network call.
        DB::afterCommit(fn () => $this->requestPurge($zone, $token));
    }

    private function requestPurge(string $zone, string $token): void
    {
        try {
            if (! Cache::add(self::DEBOUNCE_KEY, true, self::DEBOUNCE_SECONDS)) {
                return;
            }

            $response = Http::withToken($token)
                ->timeout(3)
                ->post("https://api.cloudflare.com/client/v4/zones/{$zone}/purge_cache", [
                    'purge_everything' => true,
                ]);

            // Cloudflare reports policy failures in the body as well as the
            // status. A 200 without an explicit success:true (for example an
            // intermediary's HTML page) is not a completed purge.
            if ($response->failed() || $response->json('success') !== true) {
                // Keep the window closed: an outage or a bad token must not make
                // every following save block on a fresh 3 s attempt.
                Log::warning('cloudflare purge rejected', ['status' => $response->status()]);
            }
        } catch (Throwable $exception) {
            Log::warning('cloudflare purge failed', ['error' => $exception->getMessage()]);
        }
    }
}
