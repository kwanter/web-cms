<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 */
class SippSchedule extends Model
{
    use HasFactory;

    protected $fillable = [
        'external_id',
        'hearing_date',
        'hearing_time',
        'case_number',
        'agenda',
        'courtroom',
        'parties_summary',
        'source_url',
        'raw_payload',
        'is_active',
        'last_seen_at',
        'deactivated_at',
    ];

    protected function casts(): array
    {
        return [
            'hearing_date' => 'date',
            'raw_payload' => 'array',
            'is_active' => 'boolean',
            'last_seen_at' => 'datetime',
            'deactivated_at' => 'datetime',
        ];
    }

    /**
     * Public visibility scope: active rows inside the backend-local rolling window
     * (today through today + 14 days). Used by both the public API and homepage
     * payload assembly; admin listings go through {@see static::query()} and are
     * unaffected by the date filter.
     */
    public function scopePublic(Builder $query): Builder
    {
        $today = now(config('app.timezone'))->startOfDay();
        $horizon = $today->copy()->addDays(14)->endOfDay();

        return $query
            ->where('is_active', true)
            ->whereDate('hearing_date', '>=', $today->toDateString())
            ->whereDate('hearing_date', '<=', $horizon->toDateString())
            ->orderBy('hearing_date')
            ->orderBy('hearing_time');
    }
}
