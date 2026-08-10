<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\GalleryItemResource;
use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class GalleryController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $items = GalleryItem::query()
            ->with('mediaFile:id,filename,mime_type,size,path,disk')
            ->when(
                $request->has('media_type'),
                fn ($query) => $query->where('media_type', $request->string('media_type')->value())
            )
            ->when(
                $request->boolean('is_active'),
                fn ($query) => $query->where('is_active', true)
            )
            ->when(
                $request->has('search') && $request->string('search')->isNotEmpty(),
                fn ($query) => $query->where('title', 'like', LikePattern::contains($request->string('search')->value()))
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
            'embed_url' => ['nullable', 'url', 'max:1000'],
            'thumbnail_path' => ['nullable', 'string', 'max:500'],
            'source_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'file' => [
                'required_without:embed_url',
                'nullable',
                'file',
                // AUD-15: extension + magic-byte allowlist; SVG/HTML/PHP excluded
                'mimes:jpg,jpeg,png,gif,webp,mp4,webm',
                'mimetypes:image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm',
                'max:51200',
            ],
        ]);

        $galleryItem = DB::transaction(function () use ($validated, $request) {
            $mediaFile = null;

            if ($request->hasFile('file') && ($validated['media_type'] ?? '') !== 'youtube_embed') {
                /** @var UploadedFile $file */
                $file = $request->file('file');
                $disk = config('filesystems.default', 'local');
                $directory = 'media/'.Str::random(8).'/'.date('Y/m');
                $path = $file->store($directory, $disk);

                $mediaFile = MediaFile::create([
                    'filename' => basename($path),
                    'original_name' => $file->getClientOriginalName(),
                    'mime_type' => $file->getMimeType(),
                    'size' => $file->getSize(),
                    'disk' => $disk,
                    'path' => $path,
                    'uploaded_by' => $request->user()->id,
                ]);
            }

            return GalleryItem::query()->create([
                'title' => $validated['title'],
                'media_type' => $validated['media_type'],
                'is_active' => $validated['is_active'],
                'embed_url' => $validated['embed_url'] ?? null,
                'thumbnail_path' => $validated['thumbnail_path'] ?? null,
                'source_post_id' => $validated['source_post_id'] ?? null,
                'is_featured' => $validated['is_featured'] ?? false,
                'published_at' => $validated['published_at'] ?? null,
                'sort_order' => $validated['sort_order'] ?? 0,
                'media_file_id' => $mediaFile?->id,
            ]);
        });

        return response()->json(
            GalleryItemResource::make($galleryItem->fresh('mediaFile')),
            Response::HTTP_CREATED
        );
    }

    public function show(GalleryItem $gallery_item): GalleryItemResource
    {
        return GalleryItemResource::make($gallery_item->load('mediaFile'));
    }

    public function update(Request $request, GalleryItem $gallery_item): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:255'],
            'media_type' => ['sometimes', 'required', 'string', 'in:image,video_upload,youtube_embed'],
            'is_active' => ['sometimes', 'required', 'boolean'],
            'embed_url' => ['nullable', 'url', 'max:1000'],
            'thumbnail_path' => ['nullable', 'string', 'max:500'],
            'source_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'file' => [
                'nullable',
                'file',
                // AUD-15: extension + magic-byte allowlist; SVG/HTML/PHP excluded
                'mimes:jpg,jpeg,png,gif,webp,mp4,webm',
                'mimetypes:image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm',
                'max:51200',
            ],
        ]);

        $data = [];
        DB::transaction(function () use ($request, $gallery_item, $validated, &$data): void {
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
                if ($gallery_item->mediaFile) {
                    Storage::disk($gallery_item->mediaFile->disk)->delete($gallery_item->mediaFile->path);
                    $gallery_item->mediaFile->forceDelete();
                }

                /** @var UploadedFile $file */
                $file = $request->file('file');
                $disk = config('filesystems.default', 'local');
                $directory = 'media/'.Str::random(8).'/'.date('Y/m');
                $path = $file->store($directory, $disk);

                $mediaFile = MediaFile::create([
                    'filename' => basename($path),
                    'original_name' => $file->getClientOriginalName(),
                    'mime_type' => $file->getMimeType(),
                    'size' => $file->getSize(),
                    'disk' => $disk,
                    'path' => $path,
                    'uploaded_by' => $request->user()->id,
                ]);

                $data['media_file_id'] = $mediaFile->id;
            }
        });

        $gallery_item->update($data);

        return response()->json(GalleryItemResource::make($gallery_item->fresh('mediaFile')));
    }

    /**
     * Soft delete by default (moves to trash). Force delete requires admin_it role.
     */
    public function destroy(Request $request, GalleryItem $gallery_item): JsonResponse
    {
        if ($request->boolean('force')) {
            Gate::authorize('delete', $gallery_item);

            if ($gallery_item->mediaFile) {
                Storage::disk($gallery_item->mediaFile->disk)->delete($gallery_item->mediaFile->path);
                $gallery_item->mediaFile->forceDelete();
            }
            $gallery_item->forceDelete();

            return response()->json(null, Response::HTTP_NO_CONTENT);
        }

        $gallery_item->moveToTrash();

        return response()->json([
            'message' => 'Moved to trash',
            'trash_expires_at' => $gallery_item->trash_expires_at,
        ]);
    }

    /**
     * Restore a trashed gallery item.
     */
    public function restore(GalleryItem $gallery_item): JsonResponse
    {
        Gate::authorize('restore', $gallery_item);
        $gallery_item->restoreFromTrash();

        return response()->json(GalleryItemResource::make($gallery_item->fresh('mediaFile')));
    }

    /**
     * List trashed gallery items (soft-deleted only).
     */
    public function trash(Request $request): AnonymousResourceCollection
    {
        $items = GalleryItem::onlyTrashed()
            ->with('mediaFile:id,filename,mime_type,size,path,disk')
            ->when(
                $request->has('search') && $request->string('search')->isNotEmpty(),
                fn ($q) => $q->where('title', 'like', LikePattern::contains($request->string('search')->value()))
            )
            ->orderBy('deleted_at', 'desc')
            ->paginate(24);

        return GalleryItemResource::collection($items);
    }

    /**
     * Permanently delete all trashed gallery items (admin only).
     */
    public function emptyTrash(): JsonResponse
    {
        Gate::authorize('delete', new GalleryItem);

        $trashed = GalleryItem::onlyTrashed()->get();

        foreach ($trashed as $item) {
            if ($item->mediaFile) {
                Storage::disk($item->mediaFile->disk)->delete($item->mediaFile->path);
                $item->mediaFile->forceDelete();
            }
        }

        $count = GalleryItem::onlyTrashed()->forceDelete();

        return response()->json(['deleted' => $count]);
    }

    public function storeBatch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'files' => ['required', 'array', 'max:20'],
            'files.*' => ['required', 'file', 'mimes:jpg,jpeg,png,gif,webp,mp4,webm,mov', 'max:51200'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'is_active' => ['required', 'boolean'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
        ]);

        $items = [];

        DB::transaction(function () use ($validated, $request, &$items): void {
            foreach ($validated['files'] as $index => $file) {
                /** @var UploadedFile $file */
                $mimeType = $file->getMimeType() ?: 'application/octet-stream';
                $mediaType = str_starts_with($mimeType, 'video/') ? 'video_upload' : 'image';

                $disk = config('filesystems.default', 'local');
                $directory = 'media/'.Str::random(8).'/'.date('Y/m');
                $path = $file->store($directory, $disk);

                $mediaFile = MediaFile::create([
                    'filename' => basename($path),
                    'original_name' => $file->getClientOriginalName(),
                    'mime_type' => $mimeType,
                    'size' => $file->getSize(),
                    'disk' => $disk,
                    'path' => $path,
                    'uploaded_by' => $request->user()->id,
                ]);

                $item = GalleryItem::query()->create([
                    'title' => ($validated['title'] ?? 'Gallery Item').($index > 0 ? ' ('.($index + 1).')' : ''),
                    'media_type' => $mediaType,
                    'is_active' => $validated['is_active'],
                    'is_featured' => $validated['is_featured'] ?? false,
                    'published_at' => $validated['published_at'] ?? null,
                    'sort_order' => 0,
                    'media_file_id' => $mediaFile->id,
                ]);

                $items[] = $item;
            }
        });

        return response()->json([
            'data' => GalleryItemResource::collection(collect($items)),
        ], Response::HTTP_CREATED);
    }
}
