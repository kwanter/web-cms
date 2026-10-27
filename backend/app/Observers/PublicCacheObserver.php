<?php

namespace App\Observers;

use App\Services\Cache\PublicCacheInvalidator;
use Illuminate\Database\Eloquent\Model;

/**
 * Cache invalidation for models without audit/log side effects.
 * Models needing audit trails keep their own observers, which must still
 * funnel cache invalidation through PublicCacheInvalidator.
 */
class PublicCacheObserver
{
    public function created(Model $model): void
    {
        app(PublicCacheInvalidator::class)->invalidate();
    }

    public function updated(Model $model): void
    {
        app(PublicCacheInvalidator::class)->invalidate();
    }

    public function deleted(Model $model): void
    {
        app(PublicCacheInvalidator::class)->invalidate();
    }

    public function restored(Model $model): void
    {
        app(PublicCacheInvalidator::class)->invalidate();
    }
}
