<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicGalleryItemResource;
use App\Models\GalleryItem;
use Illuminate\Http\Request;

class GalleryController extends Controller
{
    use CachesPublicResponses;

    /**
     * Flat LengthAwarePaginator::toArray() envelope; items are
     * PublicGalleryItemResource. `counts` describes the whole public
     * collection, so the gallery tabs never label themselves from one page.
     *
     * The `@return` shape is the source of the exported OpenAPI schema, so it
     * is kept precise; the method returns the array itself (Laravel converts
     * it to a JSON response) rather than a JsonResponse, which is what lets
     * the shape describe the real return value.
     *
     * @return array{current_page: int, data: array<int, array{title: string, media_type: string, file_path: ?string, file_url: string, thumbnail_path: ?string, embed_url: ?string, is_featured: bool, published_at: ?string}>, first_page_url: string, from: ?int, last_page: int, last_page_url: string, links: array<int, array{url: ?string, label: string, page: ?int, active: bool}>, next_page_url: ?string, path: string, per_page: int, prev_page_url: ?string, to: ?int, total: int, counts: array{all: int, photo: int, video: int}}
     */
    public function __invoke(Request $request): array
    {
        // Narrow before pagination; unknown values mean the whole collection.
        $type = $request->query('type');
        $type = in_array($type, ['photo', 'video'], true) ? $type : null;

        $params = ['page' => $request->integer('page', 1), 'type' => $type];

        return $this->cachePublicly('gallery', function () use ($type) {
            $query = GalleryItem::query()->with('mediaFile')->public();

            if ($type === 'photo') {
                $query->where('media_type', 'image');
            } elseif ($type === 'video') {
                $query->whereIn('media_type', ['video_upload', 'youtube_embed']);
            }

            $paginator = $query->paginate(12);
            $paginator->through(fn (GalleryItem $item) => PublicGalleryItemResource::make($item));

            // One aggregate over the same public scope; reorder() drops the
            // scope's ORDER BY, which an aggregate has no use for.
            $counts = GalleryItem::query()->public()->reorder()
                ->selectRaw("COALESCE(SUM(CASE WHEN media_type = 'image' THEN 1 ELSE 0 END), 0) as photo")
                ->selectRaw("COALESCE(SUM(CASE WHEN media_type <> 'image' THEN 1 ELSE 0 END), 0) as video")
                ->first();

            $photo = (int) ($counts->photo ?? 0);
            $video = (int) ($counts->video ?? 0);

            return [
                ...$paginator->toArray(),
                'counts' => ['all' => $photo + $video, 'photo' => $photo, 'video' => $video],
            ];
        }, $params);
    }
}
