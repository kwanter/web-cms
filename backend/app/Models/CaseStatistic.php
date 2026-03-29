<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CaseStatistic extends Model
{
    use HasFactory;

    protected $fillable = [
        'period',
        'case_type',
        'classification',
        'count',
    ];

    public function scopeForFilters(Builder $query, ?string $period, ?string $caseType): Builder
    {
        return $query
            ->when($period, fn (Builder $builder) => $builder->where('period', $period))
            ->when($caseType, fn (Builder $builder) => $builder->where('case_type', $caseType))
            ->orderByDesc('period')
            ->orderBy('classification');
    }
}
