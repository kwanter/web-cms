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
        if ($this->disk === 'local' && $this->is_pdf) {
            // Private PDFs are delivered through the application's
            // /storage/{path} route (publication-authorized), so the logical
            // URL shape is fixed and never depends on PUBLIC_DISK_URL config.
            return '/storage/'.ltrim($this->path, '/');
        }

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
            } elseif ($items->isNotEmpty()) {
                // Soft delete — cascade to linked GalleryItems. The expiry is
                // written in ONE bulk update (no per-item save + update-audit
                // noise), then each item is soft-deleted through the model so
                // the AuditObserver and cache invalidation fire exactly as
                // they did before this cascade existed (audit follow-up — a
                // bulk update would silently drop the per-item audit rows).
                GalleryItem::query()
                    ->whereIn('id', $items->pluck('id'))
                    ->update(['trash_expires_at' => now()->addDays(30)]);

                $items->each(fn (GalleryItem $item) => $item->delete());
            }
        });

        static::restored(function (MediaFile $mediaFile): void {
            // Clear BOTH deleted_at and the expiry: a restored item is live,
            // and a stale trash_expires_at would misreport it (audit follow-up).
            $mediaFile->galleryItems()
                ->withTrashed()
                ->update(['deleted_at' => null, 'trash_expires_at' => null]);
        });
    }

    public function galleryItems()
    {
        return $this->hasMany(GalleryItem::class);
    }
}
