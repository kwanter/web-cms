<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Post extends Model
{
    use HasFactory;
    use SoftDeletes;

    protected static function booted(): void
    {
        static::saving(function (Post $post): void {
            if ($post->isDirty('content')) {
                $post->content = clean($post->content, 'post-content');
            }
            if ($post->isDirty('excerpt')) {
                $post->excerpt = clean($post->excerpt, 'default');
            }
        });
    }

    protected $fillable = [
        'title',
        'slug',
        'excerpt',
        'content',
        'post_type',
        'type_category',
        'categories_json',
        'tags_json',
        'status',
        'featured_image_path',
        'featured_image_disk',
        'video_url',
        'sync_to_gallery',
        'is_featured',
        'seo_title',
        'seo_description',
        'published_at',
        'is_temporary',
        'temp_expires_at',
        'media_items',
    ];

    /**
     * Internal/administrative columns excluded from raw-model JSON
     * serialization. The public API returns Post via response()->json()
     * (no API resource), so without this the wire leaks taxonomy JSON,
     * SEO fields and admin flags. The admin API is unaffected:
     * PostResource selects its own explicit keys.
     *
     * Contract pinned by tests/Feature/Api/V1/Contract/PublicPostContractTest.php
     *
     * @var list<string>
     */
    protected $hidden = [
        'categories_json',
        'tags_json',
        'media_items',
        'is_temporary',
        'temp_expires_at',
        'seo_title',
        'seo_description',
        'featured_image_disk',
        'sync_to_gallery',
        'is_featured',
    ];

    protected function casts(): array
    {
        return [
            'published_at' => 'datetime',
            'sync_to_gallery' => 'boolean',
            'is_featured' => 'boolean',
            'is_temporary' => 'boolean',
            'temp_expires_at' => 'datetime',
            'media_items' => 'array',
            'categories_json' => 'array',
            'tags_json' => 'array',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function media(): HasMany
    {
        return $this->hasMany(PostMedia::class)->orderBy('sort_order');
    }

    public function galleryItems(): HasMany
    {
        return $this->hasMany(GalleryItem::class, 'source_post_id');
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query
            ->where('status', 'published')
            ->where(function (Builder $builder): void {
                $builder
                    ->whereNull('published_at')
                    ->orWhere('published_at', '<=', now());
            });
    }

    public function scopeTemporary(Builder $query): Builder
    {
        return $query->where('is_temporary', true);
    }

    public function isTemporary(): bool
    {
        return $this->is_temporary === true;
    }
}
