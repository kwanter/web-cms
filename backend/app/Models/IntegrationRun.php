<?php

namespace App\Models;

use App\Enums\IntegrationRunStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class IntegrationRun extends Model
{
    use HasFactory;

    protected $fillable = [
        'integration_name',
        'source',
        'status',
        'items_synced',
        'started_at',
        'finished_at',
        'error_message',
        'meta_json',
    ];

    protected $casts = [
        'status' => IntegrationRunStatus::class,
        'items_synced' => 'integer',
        'started_at' => 'datetime',
        'finished_at' => 'datetime',
        'meta_json' => 'array',
    ];

    public function scopeLatestFor(Builder $query, string $integrationName): Builder
    {
        return $query
            ->where('integration_name', $integrationName)
            ->latest('started_at')
            ->latest('id');
    }
}
