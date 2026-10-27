<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\HomepageSlide;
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
     * Total number of references across posts, collections, and homepage slides.
     */
    public function totalReferences(MediaFile $mediaFile): int
    {
        return $this->referencingPosts($mediaFile->id)->count()
            + $this->referencingCollections($mediaFile)->count()
            + HomepageSlide::query()->where('media_file_id', $mediaFile->id)->count();
    }

    /**
     * Mirror of `safe_to_delete` from MediaFileController::usage().
     */
    public function isSafeToDelete(MediaFile $mediaFile): bool
    {
        return $this->totalReferences($mediaFile) === 0;
    }

    /**
     * Determine whether posts, collections, or homepage slides reference the file.
     */
    public function isUsed(MediaFile $mediaFile): bool
    {
        return isset($this->usedMediaFileIds([$mediaFile->id])[$mediaFile->id]);
    }

    /**
     * Batch form of isUsed() for callers iterating many files: one query for
     * posts, one for collections, and one for slides, rather than per-file queries:
     * eager-loading the relation does not remove the N+1 hidden in isUsed().
     *
     * @param  list<int>  $mediaFileIds
     * @return array<int, true> set keyed by the ids that carry at least one reference
     */
    public function usedMediaFileIds(array $mediaFileIds): array
    {
        $ids = array_values(array_unique(array_filter(
            $mediaFileIds,
            static fn (int $id): bool => $id > 0,
        )));

        if ($ids === []) {
            return [];
        }

        $driver = DB::getDriverName();
        $used = [];

        $posts = Post::query()
            ->where(function ($q) use ($ids, $driver): void {
                if (in_array($driver, ['mysql', 'mariadb', 'pgsql'], true)) {
                    foreach ($ids as $id) {
                        $q->orWhereJsonContains('media_items', ['id' => $id]);
                    }
                } elseif ($driver === 'sqlite') {
                    $placeholders = implode(', ', array_fill(0, count($ids), '?'));
                    $q->whereRaw(
                        "EXISTS (
                            SELECT 1
                            FROM json_each(posts.media_items)
                            WHERE CAST(json_extract(json_each.value, '$.id') AS INTEGER) IN ({$placeholders})
                        )",
                        $ids,
                    );
                } else {
                    foreach ($ids as $id) {
                        $q->orWhere('media_items', 'like', '%"id":'.$id.',%')
                            ->orWhere('media_items', 'like', '%"id":'.$id.'}%');
                    }
                }
            })
            ->get(['media_items']);

        foreach ($posts as $post) {
            foreach ((array) ($post->media_items ?? []) as $item) {
                $id = is_array($item) ? (int) ($item['id'] ?? 0) : 0;
                if ($id > 0 && in_array($id, $ids, true)) {
                    $used[$id] = true;
                }
            }
        }

        $collectionIds = DB::table('collection_media')
            ->whereIn('media_file_id', $ids)
            ->distinct()
            ->pluck('media_file_id');

        foreach ($collectionIds as $id) {
            $used[(int) $id] = true;
        }

        $slideIds = HomepageSlide::query()->withoutGlobalScope('display-order')->whereIn('media_file_id', $ids)
            ->distinct()->pluck('media_file_id');
        foreach ($slideIds as $id) {
            $used[(int) $id] = true;
        }

        return $used;
    }

    /**
     * Same count semantics as `total_references` for accessor consumers.
     */
    public function usageCount(MediaFile $mediaFile): int
    {
        return $this->totalReferences($mediaFile);
    }
}
