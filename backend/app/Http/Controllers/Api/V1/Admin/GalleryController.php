<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\GalleryItemResource;
use App\Models\GalleryItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class GalleryController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $items = GalleryItem::query()
            ->when(
                $request->has('media_type'),
                fn ($query) => $query->where('media_type', $request->string('media_type')->value())
            )
            ->when(
                $request->boolean('is_active', false) === true || $request->has('is_active'),
                fn ($query) => $query->where('is_active', $request->boolean('is_active'))
            )
            ->when(
                $request->string('search')->isNotEmpty(),
                fn ($query) => $query->where('title', 'like', '%'.$request->string('search')->value().'%')
            )
            ->orderBy('sort_order')
            ->latest()
            ->paginate(15);

        return GalleryItemResource::collection($items);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'media_type' => ['required', 'string', 'in:image,video_upload,youtube_embed'],
            'is_active' => ['required', 'boolean'],
            'file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,gif,webp,mp4,webm,mov', 'max:51200'],
            'embed_url' => ['nullable', 'string', 'url', 'max:2048'],
            'thumbnail_path' => ['nullable', 'string', 'max:2048'],
            'source_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $data = [
            'title' => $validated['title'],
            'media_type' => $validated['media_type'],
            'is_active' => $validated['is_active'],
            'embed_url' => $validated['embed_url'] ?? null,
            'thumbnail_path' => $validated['thumbnail_path'] ?? null,
            'source_post_id' => $validated['source_post_id'] ?? null,
            'is_featured' => $validated['is_featured'] ?? false,
            'published_at' => $validated['published_at'] ?? null,
            'sort_order' => $validated['sort_order'] ?? 0,
        ];

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $path = $file->store('gallery', 'public');
            $data['file_path'] = $path;
            $data['disk'] = 'public';
        }

        $item = GalleryItem::query()->create($data);

        return response()->json(
            GalleryItemResource::make($item),
            Response::HTTP_CREATED
        );
    }

    public function show(GalleryItem $gallery_item): GalleryItemResource
    {
        return GalleryItemResource::make($gallery_item);
    }

    public function update(Request $request, GalleryItem $gallery_item): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'media_type' => ['sometimes', 'required', 'string', 'in:image,video_upload,youtube_embed'],
            'is_active' => ['sometimes', 'required', 'boolean'],
            'file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,gif,webp,mp4,webm,mov', 'max:51200'],
            'embed_url' => ['nullable', 'string', 'url', 'max:2048'],
            'thumbnail_path' => ['nullable', 'string', 'max:2048'],
            'source_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $data = [
            'title' => $validated['title'] ?? $gallery_item->title,
            'media_type' => $validated['media_type'] ?? $gallery_item->media_type,
            'is_active' => $validated['is_active'] ?? $gallery_item->is_active,
            'embed_url' => $validated['embed_url'] ?? $gallery_item->embed_url,
            'thumbnail_path' => $validated['thumbnail_path'] ?? $gallery_item->thumbnail_path,
            'source_post_id' => $validated['source_post_id'] ?? $gallery_item->source_post_id,
            'is_featured' => $validated['is_featured'] ?? $gallery_item->is_featured,
            'published_at' => $validated['published_at'] ?? $gallery_item->published_at,
            'sort_order' => $validated['sort_order'] ?? $gallery_item->sort_order,
        ];

        if ($request->hasFile('file')) {
            if ($gallery_item->file_path && $gallery_item->disk) {
                Storage::disk($gallery_item->disk)->delete($gallery_item->file_path);
            }

            $file = $request->file('file');
            $path = $file->store('gallery', 'public');
            $data['file_path'] = $path;
            $data['disk'] = 'public';
        }

        $gallery_item->update($data);

        return response()->json(GalleryItemResource::make($gallery_item));
    }

    public function destroy(GalleryItem $gallery_item): JsonResponse
    {
        if ($gallery_item->file_path && $gallery_item->disk) {
            Storage::disk($gallery_item->disk)->delete($gallery_item->file_path);
        }

        $gallery_item->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    public function storeBatch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'files'       => ['required', 'array', 'max:20'],
            'files.*'     => ['required', 'file', 'mimes:jpg,jpeg,png,gif,webp,mp4,webm,mov', 'max:51200'],
            'title'       => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'is_active'   => ['required', 'boolean'],
        ]);

        $titleBase   = $validated['title'];
        $description = $validated['description'] ?? null;
        $isActive    = $validated['is_active'];

        $maxSortOrder = GalleryItem::query()->max('sort_order') ?? 0;
        $items = [];

        foreach ($request->file('files') as $index => $file) {
            /** @var UploadedFile $file */
            $mimeType  = $file->getMimeType() ?: 'application/octet-stream';
            $mediaType = Str::startsWith($mimeType, 'video/') ? 'video_upload' : 'image';
            $path      = $file->store('gallery', 'public');

            $item = GalleryItem::query()->create([
                'title'        => $titleBase . ($index > 0 ? ' (' . ($index + 1) . ')' : ''),
                'description'  => $description,
                'media_type'   => $mediaType,
                'is_active'    => $isActive,
                'file_path'    => $path,
                'disk'         => 'public',
                'sort_order'   => $maxSortOrder + $index + 1,
            ]);

            $items[] = new GalleryItemResource($item);
        }

        return response()->json([
            'data' => $items,
        ], Response::HTTP_CREATED);
    }
}
