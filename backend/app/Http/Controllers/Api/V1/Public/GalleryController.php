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
