<?php

namespace App\Models;

use Database\Factories\HomepageSlideFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HomepageSlide extends Model
{
    /** @use HasFactory<HomepageSlideFactory> */
    use HasFactory;

    protected $fillable = [
        'media_file_id',
        'image_alt',
        'title',
        'description',
        'button_label',
        'button_url',
        'sort_order',
        'is_active',
    ];

    protected $attributes = [
        'sort_order' => 0,
        'is_active' => false,
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    // The public payload and the admin list share one display order:
    // sort_order ascending, then id ascending as the stable tiebreaker.
    protected static function booted(): void
    {
        static::addGlobalScope('display-order', function (Builder $query) {
            $query->orderBy('sort_order')->orderBy('id');
        });
    }

    /** @return BelongsTo<MediaFile, $this> */
    public function mediaFile(): BelongsTo
    {
        return $this->belongsTo(MediaFile::class);
    }
}
