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

/**
 * @property int $id
 * @property array<int, mixed>|null $media_items Referenced media payloads; list via the `array` cast, null when unset. Item shape is not guaranteed for imported data.
 */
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

    /**
     * Mirrors the posts.pdf_viewer_enabled DB default (spec
     * spec-feature-pdf-viewer-toggle §3.1 REQ-001) so a freshly created model
     * reports true when the field is omitted, instead of an unset null.
     */
    protected $attributes = [
        'pdf_viewer_enabled' => true,
    ];

    protected $fillable = [
        'title',
        'slug',
        'author_id',
        'excerpt',
        'content',
        'post_type',
        'type_category',
        'status',
        'featured_image_path',
        'featured_image_disk',
        'video_url',
        'sync_to_gallery',
        'is_featured',
        'pdf_viewer_enabled',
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
            'pdf_viewer_enabled' => 'boolean',
            'is_temporary' => 'boolean',
            'temp_expires_at' => 'datetime',
            'media_items' => 'array',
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
        return $this->belongsToMany(Category::class, 'post_category')->orderBy('name');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'post_tag')->orderBy('name');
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

    /**
     * The single definition of "publicly visible", mirroring scopePublished()
     * as an in-memory predicate. Public controllers use this instead of
     * re-inlining the status + published_at window check (TICKET-08).
     */
    public function isPublished(): bool
    {
        return $this->status === 'published'
            && ($this->published_at === null || $this->published_at <= now());
    }

    /**
     * Canonical eager-load relation set for a post/page, so the load lists are
     * defined once instead of being repeated inline across the admin and public
     * controllers (TICKET-08).
     *
     * - `author` always loaded.
     * - `media` loaded when the caller renders media (detail views, public).
     * - `categories`/`tags` only apply to type=post; pages have no taxonomy.
     *
     * @return list<string>
     */
    public static function relationsFor(string $type, bool $withMedia = false): array
    {
        $relations = ['author'];

        if ($withMedia) {
            $relations[] = 'media';
        }

        if ($type === 'post') {
            $relations[] = 'categories';
            $relations[] = 'tags';
        }

        return $relations;
    }
}
