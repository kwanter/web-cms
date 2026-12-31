<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\GalleryItemResource;
use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Services\Media\Actions\GalleryThumbnailStorage;
use App\Services\Media\Actions\MediaUploadAction;
use App\Services\Media\MediaFileService;
use App\Support\AllowedUploads;
use App\Support\LikePattern;
use App\Support\Media\MediaUsageResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class GalleryController extends Controller
{
    public function __construct(
        private readonly MediaFileService $mediaFileService,
        private readonly MediaUploadAction $uploadAction,
        private readonly MediaUsageResolver $usageResolver,
        private readonly GalleryThumbnailStorage $thumbnailStorage,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $items = GalleryItem::query()
            ->with('mediaFile:id,filename,mime_type,size,path,disk')
            ->when(
                $request->has('media_type'),
                fn ($query) => $query->where('media_type', $request->string('media_type')->value())
            )
            ->when(
                $request->has('is_active'),
                // filter_var, not (bool): (bool) 'false' === true would invert the filter
                fn ($query) => $query->where('is_active', filter_var($request->input('is_active'), FILTER_VALIDATE_BOOLEAN))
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
            'embed_url' => ['nullable', 'url:http,https', 'max:1000'],
            'thumbnail_path' => $this->thumbnailPathRules(),
            'thumbnail_file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'extensions:jpg,jpeg,png,webp', 'max:2048'],
            'media_file_id' => $this->mediaFileIdRules($request),
            'video_category' => [
                'nullable', Rule::in(GalleryItem::VIDEO_CATEGORIES),
                Rule::prohibitedIf($request->input('media_type', 'image') === 'image'),
            ],
            'source_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'file' => [
                'required_without_all:embed_url,media_file_id',
                'nullable',
                'file',
                // AUD-15: extension + magic-byte allowlist; SVG/HTML/PHP excluded
                ...AllowedUploads::rules('gallery'),
                'max:'.AllowedUploads::MAX_MEDIA_UPLOAD_KB,
            ],
        ]);

        $storedThumbnailPath = null;
        try {
            $galleryItem = DB::transaction(function () use ($validated, $request, &$storedThumbnailPath) {
                $mediaFile = null;

                if ($request->hasFile('thumbnail_file')) {
                    $storedThumbnailPath = $this->thumbnailStorage->store($request->file('thumbnail_file'));
                }

                if ($request->hasFile('file') && ($validated['media_type'] ?? '') !== 'youtube_embed') {
                    $mediaFile = $this->uploadAction->execute($request->file('file'), [], $request->user()->id);
                } elseif (! empty($validated['media_file_id'])) {
                    $mediaFile = MediaFile::query()->findOrFail($validated['media_file_id']);
                }

                return GalleryItem::query()->create([
                    'title' => $validated['title'],
                    'media_type' => $validated['media_type'],
                    'video_category' => $validated['video_category'] ?? null,
                    'is_active' => $validated['is_active'],
                    'embed_url' => $validated['embed_url'] ?? null,
                    'thumbnail_path' => $storedThumbnailPath ?? ($validated['thumbnail_path'] ?? null),
                    'source_post_id' => $validated['source_post_id'] ?? null,
                    'is_featured' => $validated['is_featured'] ?? false,
                    'published_at' => $validated['published_at'] ?? null,
                    'sort_order' => $validated['sort_order'] ?? 0,
                    'media_file_id' => $mediaFile?->id,
                ]);
            });
        } catch (Throwable $exception) {
            $this->thumbnailStorage->deleteManaged($storedThumbnailPath);

            throw $exception;
        }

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
            'embed_url' => ['nullable', 'url:http,https', 'max:1000'],
            'thumbnail_path' => $this->thumbnailPathRules(),
            'thumbnail_file' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'extensions:jpg,jpeg,png,webp', 'max:2048'],
            'media_file_id' => $this->mediaFileIdRules($request, $gallery_item),
            'video_category' => [
                'nullable', Rule::in(GalleryItem::VIDEO_CATEGORIES),
                Rule::prohibitedIf($request->input('media_type', $gallery_item->media_type) === 'image'),
            ],
            'source_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'file' => [
                'nullable',
                'file',
                // AUD-15: extension + magic-byte allowlist; SVG/HTML/PHP excluded
                ...AllowedUploads::rules('gallery'),
                'max:'.AllowedUploads::MAX_MEDIA_UPLOAD_KB,
            ],
        ]);

        $oldThumbnailPath = $gallery_item->thumbnail_path;
        $storedThumbnailPath = null;
        try {
            DB::transaction(function () use ($request, $gallery_item, $validated, &$data, &$storedThumbnailPath): void {
                $data = [
                    'title' => $validated['title'] ?? $gallery_item->title,
                    'media_type' => $validated['media_type'] ?? $gallery_item->media_type,
                    'video_category' => ($validated['media_type'] ?? $gallery_item->media_type) === 'image'
                        ? null
                        : $request->input('video_category', $gallery_item->video_category),
                    'is_active' => $validated['is_active'] ?? $gallery_item->is_active,
                    'embed_url' => $validated['embed_url'] ?? $gallery_item->embed_url,
                    'thumbnail_path' => $validated['thumbnail_path'] ?? $gallery_item->thumbnail_path,
                    'source_post_id' => $validated['source_post_id'] ?? $gallery_item->source_post_id,
                    'is_featured' => $validated['is_featured'] ?? $gallery_item->is_featured,
                    'published_at' => $validated['published_at'] ?? $gallery_item->published_at,
                    'sort_order' => $validated['sort_order'] ?? $gallery_item->sort_order,
                ];

                if ($request->hasFile('thumbnail_file')) {
                    $storedThumbnailPath = $this->thumbnailStorage->store($request->file('thumbnail_file'));
                    $data['thumbnail_path'] = $storedThumbnailPath;
                }

                if ($request->hasFile('file')) {
                    // Store the NEW file first: if uploadAction->execute() throws, the transaction
                    // rolls back and the old file (record + disk) stays intact.
                    $mediaFile = $this->uploadAction->execute($request->file('file'), [], $request->user()->id);

                    $data['media_file_id'] = $mediaFile->id;
                } elseif (array_key_exists('media_file_id', $validated)) {
                    $data['media_file_id'] = $validated['media_file_id'];
                }

                $gallery_item->update($data);
            });
        } catch (Throwable $exception) {
            $this->thumbnailStorage->deleteManaged($storedThumbnailPath);

            throw $exception;
        }

        if ($storedThumbnailPath !== null && $storedThumbnailPath !== $oldThumbnailPath) {
            DB::afterCommit(fn () => $this->thumbnailStorage->deleteManaged($oldThumbnailPath));
        }

        // A displaced media row and its bytes are deliberately kept: a gallery
        // item references shared library media, and only the media endpoints may
        // destroy it, after their update/delete policy passes.

        return response()->json(GalleryItemResource::make($gallery_item->fresh('mediaFile')));
    }

    /**
     * Soft delete by default (moves to trash). Force delete requires admin_it role.
     */
    public function destroy(Request $request, GalleryItem $gallery_item): JsonResponse
    {
        if ($request->boolean('force')) {
            Gate::authorize('delete', $gallery_item);

            if (
                $gallery_item->mediaFile !== null &&
                ! $this->usageResolver->isUsed($gallery_item->mediaFile) &&
                ! $this->hasLiveGalleryReference((int) $gallery_item->media_file_id, (int) $gallery_item->id)
            ) {
                $this->mediaFileService->destroy($gallery_item->mediaFile);
            }
            $gallery_item->forceDelete();

            return response()->json(null, Response::HTTP_NO_CONTENT);
        }

        Gate::authorize('trash', $gallery_item);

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

        $result = $this->mediaFileService->purgeGalleryTrash(onlyExpired: false);

        return response()->json(['deleted' => $result['deleted'], 'protected' => $result['protected']]);
    }

    /**
     * Permanently delete the selected trashed gallery items (admin only).
     * Backing files still in use are preserved and counted in `protected`.
     */
    public function bulkForceDelete(Request $request): JsonResponse
    {
        $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer']]);
        Gate::authorize('delete', new GalleryItem);

        return response()->json(
            $this->mediaFileService->purgeGalleryTrash(
                onlyExpired: false,
                ids: (array) $request->input('ids'),
            )
        );
    }

    public function storeBatch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'files' => ['required', 'array', 'max:20'],
            'files.*' => ['required', 'file', ...AllowedUploads::rules('gallery', allowMov: true), 'max:'.AllowedUploads::MAX_MEDIA_UPLOAD_KB],
            'title' => ['required', 'string', 'max:255'],
            'is_active' => ['required', 'boolean'],
            'is_featured' => ['nullable', 'boolean'],
            'published_at' => ['nullable', 'date'],
        ]);

        $items = [];

        DB::transaction(function () use ($validated, $request, &$items): void {
            foreach ($validated['files'] as $index => $file) {
                $mediaFile = $this->uploadAction->execute($file, [], $request->user()->id);
                $mediaType = str_starts_with($mediaFile->mime_type, 'video/') ? 'video_upload' : 'image';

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

    /** @return array<int, mixed> */
    private function thumbnailPathRules(): array
    {
        return [
            'nullable',
            'string',
            'max:500',
            function (string $attribute, mixed $value, \Closure $fail): void {
                if ($this->thumbnailStorage->isReservedPath($value)) {
                    $fail("The {$attribute} field cannot reference a managed gallery poster.");
                }
            },
        ];
    }

    /** @return array<int, mixed> */
    private function mediaFileIdRules(Request $request, ?GalleryItem $item = null): array
    {
        return [
            'nullable',
            'integer',
            function (string $attribute, mixed $value, \Closure $fail) use ($request, $item): void {
                if ($value === null) {
                    return;
                }

                $mediaFile = MediaFile::query()->find($value);
                // Read the model only while validating a real request. Scramble
                // evaluates the rule list with an unhydrated route model.
                $mediaType = $request->input('media_type', $item->media_type ?? 'image');
                $isVideo = $mediaFile !== null && str_starts_with($mediaFile->mime_type, 'video/');
                $isAllowedMime = $mediaFile !== null && in_array($mediaFile->mime_type, [
                    'image/jpeg',
                    'image/png',
                    'image/gif',
                    'image/webp',
                    'video/mp4',
                    'video/webm',
                    'video/quicktime',
                ], true);

                if (
                    $mediaFile === null ||
                    $mediaFile->disk !== 'public' ||
                    ! $isAllowedMime ||
                    ! in_array($mediaType, ['image', 'video_upload'], true) ||
                    ($mediaType === 'video_upload') !== $isVideo
                ) {
                    $fail("The {$attribute} field must reference an active public gallery image or video of the selected media type.");
                }
            },
        ];
    }

    private function hasLiveGalleryReference(int $mediaFileId, ?int $exceptGalleryItemId = null): bool
    {
        return GalleryItem::query()
            ->where('media_file_id', $mediaFileId)
            ->when($exceptGalleryItemId !== null, fn ($query) => $query->whereKeyNot($exceptGalleryItemId))
            ->exists();
    }
}
