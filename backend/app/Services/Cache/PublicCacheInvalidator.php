<?php

namespace App\Services\Cache;

use Illuminate\Support\Facades\Cache;

/**
 * Single write path for every public-cache invalidation concern.
 *
 * All model observers, sync services, and manual writes call invalidate()
 * instead of touching cache keys directly, so a new cached surface (e.g.
 * chrome:payload) cannot be forgotten by a writer again.
 *
 * WHY a global version counter instead of tag-scoped invalidation (round-9
 * review): prod runs the file/database cache driver on cPanel shared hosting,
 * where Laravel cache tags are unsupported (tags need array/redis/memcached).
 * The counter makes every read key version-qualified, so one increment
 * invalidates all surfaces at once. Cost: hourly sync jobs flush the whole
 * public cache — acceptable at this traffic level. Upgrade path: move
 * CACHE_STORE to redis/memcached, then split into per-surface tags.
 */
class PublicCacheInvalidator
{
    public function invalidate(): void
    {
        Cache::forget('homepage:payload');
        Cache::forget('chrome:payload');
        Cache::increment('public:cache:version');

        // Cloudflare holds a copy of the public API for the origin's s-maxage;
        // Laravel's own flush does not touch it.
        app(CloudflareEdgeCache::class)->purge();

        // The Next data cache and the ISR route cache are a third copy.
        app(FrontendRevalidator::class)->flush();
    }
}
