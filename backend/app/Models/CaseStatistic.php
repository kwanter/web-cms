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
        'sipp_classification_id',
        'sisa_bulan_lalu',
        'perkara_masuk',
        'putus',
        'minutasi',
        'belum_minutasi',
        'sisa',
    ];

    protected $casts = [
        'sipp_classification_id' => 'integer',
        'sisa_bulan_lalu' => 'integer',
        'perkara_masuk' => 'integer',
        'putus' => 'integer',
        'minutasi' => 'integer',
        'belum_minutasi' => 'integer',
        'sisa' => 'integer',
    ];

    public function scopeForFilters(Builder $query, ?string $period, ?string $caseType): Builder
    {
        return $query
            ->when($period, fn (Builder $builder) => $builder->where('period', $period))
            ->when($caseType, fn (Builder $builder) => $builder->where('case_type', $caseType))
            ->orderByDesc('period')
            ->orderBy('classification');
    }

    /**
     * Homepage highlights only: traffic criminal cases dominate the monthly
     * volume, so the court reports them outside the homepage statistics. The
     * full /statistik-perkara page keeps every row.
     *
     * @param  Builder<CaseStatistic>  $query
     * @return Builder<CaseStatistic>
     */
    public function scopeWithoutTrafficCases(Builder $query): Builder
    {
        return $query->where('classification', 'not like', '%lalu%lintas%');
    }
}
