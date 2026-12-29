<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Application extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'slug',
        'description',
        'url_link',
        'icon_path',
        'banner_path',
        'disk',
        'category',
        'location',
        'sort_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    /** @return Collection<int, self> */
    public static function homepageQuickLinks(): Collection
    {
        return self::query()->active()->where('location', 'homepage')->limit(8)->get();
    }

    public function serviceThumbnailPath(): ?string
    {
        if ($this->disk !== 'public' || ! preg_match('~^applications/banners/[a-z0-9_-]+\.(png|webp)$~iD', $this->banner_path ?? '')) {
            return null;
        }

        return $this->banner_path.'.tile.webp';
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true)->orderBy('sort_order');
    }
}
