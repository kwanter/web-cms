<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Survey extends Model
{
    use HasFactory;

    protected $fillable = [
        'survey_type',
        'period',
        'score',
        'link_detail',
        'summary',
    ];

    public function scopeLatestByType(Builder $query): Builder
    {
        return $query->orderByDesc('period');
    }
}
