<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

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

    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(Category::class, 'post_category');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'post_tag');
    }

    /**
     * Replace the post's relational taxonomy from display-name labels,
     * first-or-creating rows by name (slugified, collision-safe). The legacy
     * JSON columns remain the wire shape until the follow-up drop migration.
     *
     * @param  list<string>  $categoryNames
     * @param  list<string>  $tagNames
     */
    public function syncTaxonomy(array $categoryNames, array $tagNames): void
    {
        $this->categories()->sync($this->resolveTaxonomy(Category::class, $categoryNames));
        $this->tags()->sync($this->resolveTaxonomy(Tag::class, $tagNames));
    }

    /** @param  list<string>  $names */
    private function resolveTaxonomy(string $model, array $names): array
    {
        $ids = [];

        foreach ($names as $name) {
            $name = trim((string) $name);
            if ($name === '') {
                continue;
            }

            $ids[] = $model::query()->firstOrCreate(
                ['name' => $name],
                ['slug' => $this->uniqueTaxonomySlug($model, $name)],
            )->id;
        }

        return $ids;
    }

    private function uniqueTaxonomySlug(string $model, string $name): string
    {
        $base = Str::slug($name) ?: 'item';
        $slug = $base;
        $i = 2;

        while ($model::query()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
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
