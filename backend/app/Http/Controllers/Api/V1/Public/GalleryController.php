<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicGalleryItemResource;
use App\Models\GalleryItem;
use Illuminate\Http\JsonResponse;

class GalleryController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $items = GalleryItem::query()->public()->paginate(12);
        $items->through(fn (GalleryItem $item) => PublicGalleryItemResource::make($item));

        return response()->json($items);
    }
}
