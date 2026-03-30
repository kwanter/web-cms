<?php

namespace App\Observers;

use App\Support\AuditLogger;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class AuditObserver
{
    public function created(Model $model): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('create', $model->getTable(), $model, $model->getAttributes());
    }

    public function updated(Model $model): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('update', $model->getTable(), $model, $model->getChanges());
    }

    public function deleted(Model $model): void
    {
        Cache::forget('homepage:payload');
        AuditLogger::log('delete', $model->getTable(), $model);
    }
}
