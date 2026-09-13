<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $survey_type
 * @property string $period
 * @property string|float|null $score
 * @property string|float|null $max_score
 * @property string|null $link_detail
 * @property string|null $summary
 * @property int|null $respondents_total
 * @property int|null $respondents_male
 * @property int|null $respondents_female
 * @property int|null $edu_tidak_sekolah
 * @property int|null $edu_sd
 * @property int|null $edu_smp
 * @property int|null $edu_sma_smk
 * @property int|null $edu_d1
 * @property int|null $edu_d2
 * @property int|null $edu_d3
 * @property int|null $edu_d4
 * @property int|null $edu_s1
 * @property int|null $edu_s2
 * @property int|null $edu_s3
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class Survey extends Model
{
    use HasFactory;

    protected $fillable = [
        'survey_type',
        'period',
        'score',
        'max_score',
        'link_detail',
        'summary',
        'respondents_total',
        'respondents_male',
        'respondents_female',
        'edu_tidak_sekolah',
        'edu_sd',
        'edu_smp',
        'edu_sma_smk',
        'edu_d1',
        'edu_d2',
        'edu_d3',
        'edu_d4',
        'edu_s1',
        'edu_s2',
        'edu_s3',
    ];

    protected function casts(): array
    {
        return [
            'respondents_total' => 'integer',
            'respondents_male' => 'integer',
            'respondents_female' => 'integer',
            'edu_tidak_sekolah' => 'integer',
            'edu_sd' => 'integer',
            'edu_smp' => 'integer',
            'edu_sma_smk' => 'integer',
            'edu_d1' => 'integer',
            'edu_d2' => 'integer',
            'edu_d3' => 'integer',
            'edu_d4' => 'integer',
            'edu_s1' => 'integer',
            'edu_s2' => 'integer',
            'edu_s3' => 'integer',
        ];
    }

    public function scopeLatestByType(Builder $query): Builder
    {
        return $query->orderByDesc('period');
    }
}
