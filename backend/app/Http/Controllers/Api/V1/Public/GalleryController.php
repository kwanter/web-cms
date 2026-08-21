<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicGalleryItemResource;
use App\Models\GalleryItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GalleryController extends Controller
{
    use CachesPublicResponses;

    /**
     * Flat LengthAwarePaginator::toArray() envelope; items are
     * PublicGalleryItemResource.
     *
     * @return array{current_page: int, data: array<int, array{id: int, title: string, media_type: string, file_path: ?string, disk: string, thumbnail_path: ?string, embed_url: ?string, source_post_id: ?int, media_file_id: ?int, is_featured: bool, is_active: bool, published_at: ?string, sort_order: int, created_at: ?string, updated_at: ?string, deleted_at: ?string, trash_expires_at: ?string}>, first_page_url: string, from: ?int, last_page: int, last_page_url: string, links: array<int, array{url: ?string, label: string, page: ?int, active: bool}>, next_page_url: ?string, path: string, per_page: int, prev_page_url: ?string, to: ?int, total: int}
     */
    public function __invoke(Request $request): JsonResponse
    {
        $params = ['page' => $request->integer('page', 1)];

        $items = $this->cachePublicly('gallery', function () {
            $paginator = GalleryItem::query()->public()->paginate(12);
            $paginator->through(fn (GalleryItem $item) => PublicGalleryItemResource::make($item));

            return $paginator->toArray();
        }, $params);

        return response()->json($items);
    }
}
