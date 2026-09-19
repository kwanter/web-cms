<?php

namespace App\Models;

use App\Support\Media\MediaUsageResolver;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

/** @property Collection $loadedGalleryItems */
/** @property Carbon|null $trash_expires_at */
class MediaFile extends Model
{
    use HasFactory, SoftDeletes;

    /** @var \Illuminate\Support\Collection<int, GalleryItem>|null */
    public ?\Illuminate\Support\Collection $loadedGalleryItems = null;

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
        return app(MediaUsageResolver::class)->isUsed($this);
    }

    public function getUsageCountAttribute(): int
    {
        return app(MediaUsageResolver::class)->usageCount($this);
    }

    public function getUrlAttribute(): string
    {
        return Storage::disk($this->disk)->url($this->path);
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

        return round($size, 1).' '.$units[$unit];
    }

    protected static function booted(): void
    {
        // Capture linked gallery items before deletion — the DB FK constraint
        // (nullOnDelete) nulls media_file_id during force-delete, making the
        // relation query return empty in the `deleted` event.
        static::deleting(function (MediaFile $mediaFile): void {
            $mediaFile->loadedGalleryItems = $mediaFile->galleryItems()->get();
        });

        static::deleted(function (MediaFile $mediaFile): void {
            $items = $mediaFile->loadedGalleryItems ?? collect();
            if ($mediaFile->isForceDeleting()) {
                // Force delete — cascade hard delete
                $items->each(fn (GalleryItem $item) => $item->forceDelete());
            } else {
                // Soft delete — cascade soft delete to linked GalleryItems,
                // with the same 30-day expiry bookkeeping as PostObserver so
                // the gallery purge can reap them (audit P4 / S5).
                $items->each(function (GalleryItem $item): void {
                    $item->trash_expires_at = now()->addDays(30);
                    $item->save();
                    $item->delete();
                });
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
