<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class YoutubeItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'source_name',
        'source_url',
        'video_id',
        'title',
        'watch_url',
        'embed_url',
        'thumbnail_url',
        'summary',
        'published_at',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'published_at' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    public function scopePublic(Builder $query): Builder
    {
        return $query
            ->where('is_active', true)
            ->latest('published_at');
    }
}
