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
 * @property array<string, int>|null $education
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
        'education',
    ];

    protected function casts(): array
    {
        return [
            'respondents_total' => 'integer',
            'respondents_male' => 'integer',
            'respondents_female' => 'integer',
            'education' => 'array',
        ];
    }

    public function scopeLatestByType(Builder $query): Builder
    {
        return $query->orderByDesc('period');
    }
}
