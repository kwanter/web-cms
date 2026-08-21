<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Support\Facades\Cache;

/**
 * Cache public read responses for 60s with version-based invalidation.
 *
 * Observers bump 'public:cache:version' on any model write, which atomically
 * invalidates all keys (old keys expire naturally after 60s TTL).
 *
 * ponytail: orphaned keys from prior versions expire harmlessly within 60s —
 * no prefix scan needed (database cache driver has no prefix support).
 */
trait CachesPublicResponses
{
    /**
     * @template T
     *
     * @param  \Closure(): T  $callback
     * @return T
     */
    private function cachePublicly(string $resource, \Closure $callback, array $params = [])
    {
        $version = Cache::get('public:cache:version', 0);
        $key = 'public:'.$resource.':'.$version.':'.sha1(serialize($params));

        return Cache::remember($key, 60, $callback);
    }
}
