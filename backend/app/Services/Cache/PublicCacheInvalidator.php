<?php

namespace App\Services\Cache;

use Illuminate\Support\Facades\Cache;

/**
 * Single write path for every public-cache invalidation concern.
 *
 * All model observers, sync services, and manual writes call invalidate()
 * instead of touching cache keys directly, so a new cached surface (e.g.
 * chrome:payload) cannot be forgotten by a writer again.
 */
class PublicCacheInvalidator
{
    public function invalidate(): void
    {
        Cache::forget('homepage:payload');
        Cache::forget('chrome:payload');
        Cache::increment('public:cache:version');
    }
}
