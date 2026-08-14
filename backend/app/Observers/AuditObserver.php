<?php

namespace App\Observers;

use App\Services\Cache\PublicCacheInvalidator;
use App\Support\AuditLogger;
use Illuminate\Database\Eloquent\Model;

class AuditObserver
{
    private function invalidateCache(): void
    {
        app(PublicCacheInvalidator::class)->invalidate();
    }

    public function created(Model $model): void
    {
        $this->invalidateCache();
        AuditLogger::log('create', $model->getTable(), $model, $model->getAttributes());
    }

    public function updated(Model $model): void
    {
        $this->invalidateCache();
        AuditLogger::log('update', $model->getTable(), $model, $model->getChanges());
    }

    public function deleted(Model $model): void
    {
        $this->invalidateCache();
        AuditLogger::log('delete', $model->getTable(), $model);
    }
}
