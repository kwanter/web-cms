<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class MediaFile extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'filename',
        'original_name',
        'mime_type',
        'size',
        'disk',
        'path',
        'uploaded_by',
        'alt_text',
        'description',
        'is_favorite',
        'deleted_at',
        'trash_expires_at',
    ];

    protected function casts(): array
    {
        return [
            'size' => 'integer',
            'is_favorite' => 'boolean',
            'deleted_at' => 'datetime',
            'trash_expires_at' => 'datetime',
        ];
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function collections(): BelongsToMany
    {
        return $this->belongsToMany(Collection::class, 'collection_media')
            ->withPivot('sort_order', 'added_at')
            ->orderBy('sort_order');
    }

    public function getIsUsedAttribute(): bool
    {
        return $this->posts()->exists() ||
               $this->pages()->exists() ||
               $this->collections()->exists();
    }

    public function posts()
    {
        return $this->morphedByMany(Post::class, 'media', 'media_items');
    }

    public function pages()
    {
        return $this->morphedByMany(Post::class, 'media', 'media_items')
                    ->where('post_type', 'page');
    }

    public function getUsageCountAttribute(): int
    {
        return $this->posts()->count() +
               $this->pages()->count() +
               $this->collections()->count();
    }

    public function getUrlAttribute(): string
    {
        return "/storage/{$this->path}";
    }

    public function getIsImageAttribute(): bool
    {
        return str_starts_with($this->mime_type, 'image/');
    }

    public function getIsPdfAttribute(): bool
    {
        return $this->mime_type === 'application/pdf';
    }

    public function getIsVideoAttribute(): bool
    {
        return str_starts_with($this->mime_type, 'video/');
    }

    public function getFormattedSizeAttribute(): string
    {
        $units = ['B', 'KB', 'MB', 'GB'];
        $size = $this->size;
        $unit = 0;

        while ($size >= 1024 && $unit < 3) {
            $size /= 1024;
            $unit++;
        }

        return round($size, 1) . ' ' . $units[$unit];
    }

    public function scopeFavorites($query)
    {
        return $query->where('is_favorite', true);
    }

    protected static function booted(): void
    {
        static::deleted(function (MediaFile $mediaFile): void {
            if (is_null($mediaFile->deleted_at)) {
                // Soft delete — cascade soft delete to linked GalleryItems
                $mediaFile->galleryItems()->delete();
            } else {
                // Force delete — cascade hard delete
                $mediaFile->galleryItems()->withTrashed()->forceDelete();
            }
        });

        static::restored(function (MediaFile $mediaFile): void {
            $mediaFile->galleryItems()->withTrashed()->restore();
        });
    }

    public function galleryItems()
    {
        return $this->hasMany(GalleryItem::class);
    }
}