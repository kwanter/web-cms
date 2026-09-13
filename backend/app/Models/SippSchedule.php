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
     * Public visibility scope: active rows. Without an explicit date the query
     * returns the backend-local rolling window (today through today + 14 days)
     * — the homepage "Terkini" view. An explicit $date (the /jadwal-sidang
     * date filter) queries that exact day WITHOUT the window clamp, so past
     * hearings recorded in the database stay reachable; the clamp is a
     * freshness default, not a data boundary. Admin listings go through
     * {@see static::query()} and are unaffected by the date filter.
     */
    public function scopePublic(Builder $query, ?string $date = null): Builder
    {
        return $query
            ->where('is_active', true)
            ->when(
                $date !== null && $date !== '',
                fn (Builder $q): Builder => $q->whereDate('hearing_date', $date),
                fn (Builder $q): Builder => $q
                    ->whereDate(
                        'hearing_date',
                        '>=',
                        now(config('app.timezone'))->startOfDay()->toDateString(),
                    )
                    ->whereDate(
                        'hearing_date',
                        '<=',
                        now(config('app.timezone'))->startOfDay()->addDays(14)->endOfDay()->toDateString(),
                    ),
            )
            ->orderBy('hearing_date')
            ->orderBy('hearing_time');
    }
}
