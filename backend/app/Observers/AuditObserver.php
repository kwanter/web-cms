<?php

namespace App\Observers;

use App\Support\AuditLogger;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class AuditObserver
{
    private function invalidateCache(): void
    {
        Cache::forget('homepage:payload');
        Cache::increment('public:cache:version');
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
