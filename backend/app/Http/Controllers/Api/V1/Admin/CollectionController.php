<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StoreCollectionRequest;
use App\Http\Requests\Api\V1\Admin\UpdateCollectionRequest;
use App\Http\Resources\Api\V1\Admin\CollectionResource;
use App\Http\Resources\Api\V1\Admin\MediaFileResource;
use App\Models\Collection;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class CollectionController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Collection::class);

        $collections = Collection::query()
            ->with('creator:id,name')
            ->withCount('mediaFiles')
            ->when(
                $request->string('search')->isNotEmpty(),
                fn ($query) => $query->where('name', 'like', LikePattern::contains($request->string('search')->value()))
            )
            ->orderBy('name')
            ->latest()
            ->paginate(15);

        return CollectionResource::collection($collections);
    }

    public function store(StoreCollectionRequest $request): JsonResponse
    {
        $collection = Collection::create([
            'name' => $request->validated('name'),
            'slug' => $request->validated('slug'),
            'description' => $request->validated('description'),
            'created_by' => $request->user()->id,
        ]);

        return CollectionResource::make($collection->load('creator:id,name')->loadCount('mediaFiles'))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Collection $collection): CollectionResource
    {
        $this->authorize('view', $collection);

        return CollectionResource::make($collection->load('creator:id,name')->loadCount('mediaFiles'));
    }

    public function update(UpdateCollectionRequest $request, Collection $collection): JsonResponse
    {
        $this->authorize('update', $collection);

        $collection->update($request->validated());

        return CollectionResource::make($collection->load('creator:id,name')->loadCount('mediaFiles'))->response();
    }

    public function destroy(Collection $collection): JsonResponse
    {
        $this->authorize('delete', $collection);

        $collection->mediaFiles()->detach();
        $collection->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    public function media(Collection $collection): AnonymousResourceCollection
    {
        $this->authorize('view', $collection);

        $files = $collection->mediaFiles()
            ->with('uploader:id,name')
            ->orderByPivot('sort_order')
            ->latest()
            ->paginate(24);

        return MediaFileResource::collection($files);
    }

    public function addMedia(Request $request, Collection $collection): JsonResponse
    {
        $request->validate([
            'media_ids' => ['required', 'array', 'min:1'],
            'media_ids.*' => ['integer', 'exists:media_files,id'],
        ]);

        $collection->mediaFiles()->syncWithoutDetaching($request->input('media_ids'));

        return response()->json([
            'added' => count($request->input('media_ids')),
        ]);
    }

    public function removeMedia(Request $request, Collection $collection): JsonResponse
    {
        $request->validate([
            'media_id' => ['required', 'integer', 'exists:media_files,id'],
        ]);

        $collection->mediaFiles()->detach($request->input('media_id'));

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }
}
