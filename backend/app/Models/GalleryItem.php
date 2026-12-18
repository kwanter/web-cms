<?php

namespace App\Models;

use App\Services\Media\Actions\GalleryThumbnailStorage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

/**
 * @property int $id
 * @property string|null $video_category
 * @property-read MediaFile|null $mediaFile
 */
class GalleryItem extends Model
{
    use HasFactory, SoftDeletes;

    protected static function booted(): void
    {
        static::forceDeleted(static function (GalleryItem $galleryItem): void {
            $thumbnailPath = $galleryItem->thumbnail_path;

            DB::afterCommit(static function () use ($thumbnailPath): void {
                app(GalleryThumbnailStorage::class)->deleteManaged($thumbnailPath);
            });
        });
    }

    /**
     * Video media types. The public `type=video` filter and the collection
     * counts both read this list, so a tab can never advertise an item its
     * own filter would hide.
     */
    public const VIDEO_MEDIA_TYPES = ['video_upload', 'youtube_embed'];

    public const VIDEO_CATEGORIES = ['ptsp', 'zona_integritas'];

    protected $fillable = [
        'video_category',
        'title',
        'media_type',
        'file_path',
        'disk',
        'thumbnail_path',
        'embed_url',
        'source_post_id',
        'is_featured',
        'is_active',
        'published_at',
        'sort_order',
        'media_file_id',
    ];

    protected function casts(): array
    {
        return [
            'is_featured' => 'boolean',
            'is_active' => 'boolean',
            'published_at' => 'datetime',
            'deleted_at' => 'datetime',
            'trash_expires_at' => 'datetime',
        ];
    }

    public function sourcePost(): BelongsTo
    {
        return $this->belongsTo(Post::class, 'source_post_id');
    }

    public function mediaFile(): BelongsTo
    {
        return $this->belongsTo(MediaFile::class);
    }

    /**
     * URL for the gallery item — prefers linked MediaFile, falls back to legacy file_path.
     */
    public function getUrlAttribute(): string
    {
        if ($this->mediaFile) {
            return $this->mediaFile->url;
        }

        return $this->file_path
            ? "/storage/{$this->file_path}"
            : '';
    }

    /**
     * MIME type — from MediaFile or inferred from media_type.
     */
    public function getMimeTypeAttribute(): ?string
    {
        if ($this->mediaFile) {
            return $this->mediaFile->mime_type;
        }

        return match ($this->media_type) {
            'image' => 'image/jpeg',
            'video_upload' => 'video/mp4',
            default => null,
        };
    }

    /**
     * Size in bytes — from MediaFile or null.
     */
    public function getSizeAttribute(): ?int
    {
        return $this->mediaFile?->size;
    }

    /**
     * Public gallery tab: 'photo', 'video', or anything else for the whole
     * collection. One definition for the listing query and the counts.
     *
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeOfType(Builder $query, string $type): Builder
    {
        return match ($type) {
            'photo' => $query->where('media_type', 'image'),
            'video' => $query->whereIn('media_type', self::VIDEO_MEDIA_TYPES),
            default => $query,
        };
    }

    /**
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopePublic(Builder $query): Builder
    {
        return $query
            ->where('is_active', true)
            ->where(function (Builder $builder): void {
                $builder
                    ->whereNull('published_at')
                    ->orWhere('published_at', '<=', now());
            })
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->latest('published_at');
    }

    /**
     * Move to trash — sets trash_expires_at for auto-cleanup.
     */
    public function moveToTrash(): void
    {
        $this->deleted_at = now();
        $this->trash_expires_at = now()->addDays(30);
        $this->save();
    }

    /**
     * Restore from trash — clears trash_expires_at.
     */
    public function restoreFromTrash(): void
    {
        $this->deleted_at = null;
        $this->trash_expires_at = null;
        $this->save();
    }
}
