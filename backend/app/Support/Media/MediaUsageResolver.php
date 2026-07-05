<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\MediaFile;
use App\Models\Post;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Single source of truth for MediaFile usage and delete protection.
 *
 * Imported WordPress images are persisted as JSON in `posts.media_items`,
 * so usage must be resolved at the DB layer with a SQLite-safe fallback.
 * Existing polymorphic `media_items` pivot rows are intentionally NOT used
 * for imported usage (see WordPress Post Import Hardening tech plan,
 * section "MediaFile Usage and Delete Protection").
 */
class MediaUsageResolver
{
    /**
     * Return all post rows that reference the given MediaFile id.
     *
     * @return Collection<int, Post>
     */
    public function referencingPosts(int $mediaFileId): Collection
    {
        $driver = DB::getDriverName();

        $query = Post::query()
            ->where(function ($q) use ($mediaFileId, $driver) {
                if (in_array($driver, ['mysql', 'mariadb', 'pgsql'], true)) {
                    $q->whereJsonContains('media_items', ['id' => $mediaFileId]);
                } elseif ($driver === 'sqlite') {
                    $q->whereRaw(
                        "EXISTS (
                            SELECT 1
                            FROM json_each(posts.media_items)
                            WHERE CAST(json_extract(json_each.value, '$.id') AS INTEGER) = ?
                        )",
                        [$mediaFileId],
                    );
                } else {
                    $q->where(function ($fallback) use ($mediaFileId) {
                        $fallback
                            ->where('media_items', 'like', '%"id":'.$mediaFileId.',%')
                            ->orWhere('media_items', 'like', '%"id":'.$mediaFileId.'}%');
                    });
                }
            })
            ->get(['id', 'title', 'post_type']);

        return $query;
    }

    /**
     * @return Collection<int, object{id:int,name:string}>
     */
    public function referencingCollections(MediaFile $mediaFile): Collection
    {
        $mediaFile->loadMissing('collections:id,name');

        return $mediaFile->collections->map(fn ($col) => (object) ['id' => $col->id, 'name' => $col->name]);
    }

    /**
     * Total number of references across posts + collections.
     */
    public function totalReferences(MediaFile $mediaFile): int
    {
        return $this->referencingPosts($mediaFile->id)->count()
            + $this->referencingCollections($mediaFile)->count();
    }

    /**
     * Mirror of `safe_to_delete` from MediaFileController::usage().
     */
    public function isSafeToDelete(MediaFile $mediaFile): bool
    {
        return $this->totalReferences($mediaFile) === 0;
    }

    /**
     * Determine whether the file is referenced by at least one post or collection.
     */
    public function isUsed(MediaFile $mediaFile): bool
    {
        return $this->totalReferences($mediaFile) > 0;
    }

    /**
     * Same count semantics as `total_references` for accessor consumers.
     */
    public function usageCount(MediaFile $mediaFile): int
    {
        return $this->totalReferences($mediaFile);
    }
}
