<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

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
    ];

    protected function casts(): array
    {
        return [
            'hearing_date' => 'date',
            'raw_payload' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function scopePublic(Builder $query): Builder
    {
        return $query
            ->where('is_active', true)
            ->orderBy('hearing_date')
            ->orderBy('hearing_time');
    }
}
