<?php

declare(strict_types=1);

namespace App\Services\Cache;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Tells the Next.js app to drop its data cache and its ISR route cache.
 *
 * Laravel's cache flush and the Cloudflare purge both miss those two layers:
 * without this call a published post waits for the 30 s data cache and the
 * 60 s route revalidate before a visitor sees it.
 *
 * No debounce here on purpose. The invalidation fired by `Post::created()` runs
 * before the caller's `syncTaxonomy()` / gallery sync, and a second admin save
 * can land seconds later; a time window would swallow exactly those later,
 * correct announcements and leave the page stale until the fallback window.
 * The call is local and cheap, and the expensive Cloudflare purge keeps its own
 * window. Failures are logged and swallowed; nothing is attempted without an
 * explicit URL and secret.
 */
class FrontendRevalidator
{
    public function flush(): void
    {
        $url = (string) config('services.frontend.revalidate_url', '');
        $secret = (string) config('services.frontend.revalidate_secret', '');

        if ($url === '' || $secret === '') {
            return;
        }

        // Same rule as the edge purge: never inside an open transaction, and
        // never for a write that rolls back.
        DB::afterCommit(fn () => $this->request($url, $secret));
    }

    private function request(string $url, string $secret): void
    {
        try {
            $response = Http::withHeaders(['x-revalidate-secret' => $secret])
                ->timeout(2)
                ->post($url);

            if ($response->failed()) {
                Log::warning('frontend revalidate rejected', ['status' => $response->status()]);
            }
        } catch (Throwable $exception) {
            Log::warning('frontend revalidate failed', ['error' => $exception->getMessage()]);
        }
    }
}
