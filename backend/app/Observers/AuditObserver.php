<?php

namespace App\Observers;

use App\Support\AuditLogger;
use Illuminate\Database\Eloquent\Model;

class AuditObserver
{
    public function created(Model $model): void
    {
        AuditLogger::log('create', $model->getTable(), $model, $model->getAttributes());
    }

    public function updated(Model $model): void
    {
        AuditLogger::log('update', $model->getTable(), $model, $model->getChanges());
    }

    public function deleted(Model $model): void
    {
        AuditLogger::log('delete', $model->getTable(), $model);
    }
}
