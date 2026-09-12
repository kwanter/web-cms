<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string|null $source_name
 * @property string $source_url
 * @property string $video_id
 * @property string $title
 * @property string $watch_url
 * @property string $embed_url
 * @property string|null $thumbnail_url
 * @property string|null $summary
 * @property Carbon|null $published_at
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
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
