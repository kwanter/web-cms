<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\SyncPostGalleryAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StorePostRequest;
use App\Http\Requests\Api\V1\Admin\UpdatePostRequest;
use App\Http\Resources\Api\V1\Admin\PostMediaResource;
use App\Http\Resources\Api\V1\Admin\PostResource;
use App\Models\Post;
use App\Models\PostMedia;
use App\Services\PostMediaCleanupService;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class PostController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $posts = Post::query()
            ->where('post_type', 'post')
            ->when(
                $request->filled('status'),
                fn ($query) => $query->where('status', $request->string('status')->value())
            )
            ->when(
                $request->filled('type_category'),
                fn ($query) => $query->where('type_category', $request->string('type_category')->value())
            )
            ->when(
                $request->filled('search'),
                fn ($query) => $query->where('title', 'like', LikePattern::contains($request->string('search')->value()))
            )
            ->when(
                $request->filled('author_id'),
                fn ($query) => $query->where('author_id', $request->integer('author_id'))
            )
            ->with('author')
            ->latest('published_at')
            ->latest('created_at')
            ->paginate(15);

        return response()->json([
            'data' => PostResource::collection($posts->items()),
            'links' => [
                'first' => $posts->url(1),
                'last' => $posts->url($posts->lastPage()),
                'prev' => $posts->previousPageUrl(),
                'next' => $posts->nextPageUrl(),
            ],
            'meta' => [
                'current_page' => $posts->currentPage(),
                'from' => $posts->firstItem(),
                'last_page' => $posts->lastPage(),
                'links' => $posts->linkCollection()->toArray(),
                'path' => $posts->path(),
                'per_page' => $posts->perPage(),
                'to' => $posts->lastItem(),
                'total' => $posts->total(),
            ],
        ]);
    }

    public function store(StorePostRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $validated['post_type'] = 'post';
        // Auto-assign the authenticated user as author
        $validated['author_id'] = $request->user()->id;
        $validated = $this->normalizePublicationData($validated);

        $post = Post::query()->create($validated);

        return response()->json(
            PostResource::make($post->load('author')),
            Response::HTTP_CREATED
        );
    }

    public function show(Post $post): PostResource
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        return PostResource::make($post->load(['author', 'media']));
    }

    public function update(UpdatePostRequest $request, Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $this->authorize('update', $post);

        $oldContent = $post->content;
        $post->update($this->normalizePublicationData($request->validated(), $post));

        // If content changed during this update, diff it against tracked
        // PostMedia and clean up orphans. Use wasChanged() (not isDirty()):
        // isDirty() is always false after update() because Eloquent clears
        // dirty state during the write. See laravel-review-anti-slop-bugs.md.
        if ($post->wasChanged('content') && $oldContent !== null) {
            $cleanup = app(PostMediaCleanupService::class);
            $filePaths = $cleanup->extractFilePathsFromContent((string) $post->content);
            $orphans = $cleanup->findOrphansByFilePaths($post, $filePaths);
            foreach ($orphans as $media) {
                $cleanup->deleteMediaAndFile($media);
            }
        }

        return response()->json(
            PostResource::make($post->load('author'))
        );
    }

    public function destroy(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $this->authorize('delete', $post);

        $post->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    public function preview(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $frontendBase = rtrim(config('app.frontend_url', 'http://localhost:3000'), '/');
        $expiresAt = now()->addMinutes(15)->timestamp;

        // Generate signed URL for API endpoint to get signature params
        $apiSignedUrl = URL::temporarySignedRoute(
            'api.v1.public.previews.posts',
            $expiresAt,
            ['post' => $post->id]
        );

        // Extract signature params from API URL
        $parsed = parse_url($apiSignedUrl);
        parse_str($parsed['query'] ?? '', $params);

        // Build frontend preview URL with same signature params
        $previewUrl = $frontendBase.'/preview/posts/'.$post->id
            .'?expires='.($params['expires'] ?? '')
            .'&signature='.($params['signature'] ?? '');

        return response()->json([
            'preview_url' => $previewUrl,
        ]);
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function normalizePublicationData(array $validated, ?Post $existing = null): array
    {
        if (($validated['status'] ?? null) === 'published') {
            $validated['published_at'] = $validated['published_at']
                ?? $existing?->published_at
                ?? now();
        }

        if (($validated['status'] ?? null) === 'draft') {
            $validated['published_at'] = null;
        }

        return $validated;
    }

    public function uploadMedia(Request $request, Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $request->validate([
            'file' => [
                'required',
                'file',
                'mimes:jpg,jpeg,png,gif,webp,mp4,webm,mov',
                // Cross-check real MIME from content; SVG intentionally excluded.
                'mimetypes:image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime',
                'max:51200',
            ],
            'title' => ['nullable', 'string', 'max:255'],
            'caption' => ['nullable', 'string', 'max:1000'],
            'alt_text' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $disk = config('filesystems.default', 'public');
        $directory = 'posts/'.$post->id.'/media';
        $path = $file->store($directory, $disk);

        $mimeType = $file->getMimeType() ?: 'application/octet-stream';
        $mediaType = Str::startsWith($mimeType, 'video/') ? 'video' : 'image';

        $maxSortOrder = $post->media()->max('sort_order') ?? 0;

        $media = PostMedia::query()->create([
            'post_id' => $post->id,
            'media_type' => $mediaType,
            'title' => $request->input('title') ?: $file->getClientOriginalName(),
            'original_name' => $file->getClientOriginalName(),
            'file_path' => $path,
            'disk' => $disk,
            'caption' => $request->input('caption'),
            'alt_text' => $request->input('alt_text'),
            'mime_type' => $mimeType,
            'size' => $file->getSize(),
            'sort_order' => $maxSortOrder + 1,
        ]);

        return response()->json([
            'data' => new PostMediaResource($media),
        ], Response::HTTP_CREATED);
    }

    public function deleteMedia(Post $post, PostMedia $media): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);
        abort_unless($media->post_id === $post->id, Response::HTTP_NOT_FOUND);

        // Delete physical file before removing DB record — same pattern as GalleryController
        if ($media->file_path && $media->disk) {
            Storage::disk($media->disk)->delete($media->file_path);
        }
        $media->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    /**
     * Upload a file as an inline attachment embedded in the rich text editor.
     * Stores the file and creates a PostMedia record so the backend can track
     * it for future cleanup when the file is removed from the content.
     */
    public function uploadInlineAttachment(Request $request, Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,zip,txt,csv,jpg,jpeg,png,gif,webp,mp3,mp4,webm', 'max:51200'],
            'title' => ['nullable', 'string', 'max:255'],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $disk = config('filesystems.default', 'public');
        $directory = 'posts/'.$post->id.'/attachments';
        $path = $file->store($directory, $disk);

        $mimeType = $file->getMimeType() ?: 'application/octet-stream';
        $maxSortOrder = $post->media()->max('sort_order') ?? 0;

        $media = PostMedia::query()->create([
            'post_id' => $post->id,
            'media_type' => 'attachment',
            'title' => $request->input('title') ?: $file->getClientOriginalName(),
            'original_name' => $file->getClientOriginalName(),
            'file_path' => $path,
            'disk' => $disk,
            'mime_type' => $mimeType,
            'size' => $file->getSize(),
            'sort_order' => $maxSortOrder + 1,
        ]);

        return response()->json([
            'data' => new PostMediaResource($media),
        ], Response::HTTP_CREATED);
    }

    public function updateMedia(Request $request, Post $post, PostMedia $media): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);
        abort_unless($media->post_id === $post->id, Response::HTTP_NOT_FOUND);

        $data = $request->validate([
            'sync_to_gallery' => ['boolean'],
            'title' => ['nullable', 'string', 'max:255'],
            'caption' => ['nullable', 'string', 'max:1000'],
        ]);

        // Auto-name with post title + timestamp when toggling sync ON
        $togglingOn = ($data['sync_to_gallery'] ?? null) === true
            && $media->sync_to_gallery !== true;
        if ($togglingOn && ! array_key_exists('title', $data)) {
            $data['title'] = $post->title.' - '.now()->format('d M Y H:i');
        }

        $media->update($data);

        // Re-sync gallery since per-media sync flag changed
        if (array_key_exists('sync_to_gallery', $data)) {
            Cache::forget('homepage:payload');
            app(SyncPostGalleryAction::class)->execute($post->fresh());
        }

        return response()->json([
            'data' => new PostMediaResource($media->fresh()),
        ]);
    }

    public function uploadMediaBatch(Request $request, Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $request->validate([
            'files' => ['required', 'array', 'max:20'],
            'files.*' => ['required', 'file', 'mimes:jpg,jpeg,png,gif,webp,mp4,webm,mov', 'max:51200'],
            'title' => ['nullable', 'string', 'max:255'],
            'caption' => ['nullable', 'string', 'max:1000'],
            'alt_text' => ['nullable', 'string', 'max:500'],
        ]);

        $disk = config('filesystems.default', 'public');
        $directory = 'posts/'.$post->id.'/media';
        $maxSortOrder = $post->media()->max('sort_order') ?? 0;

        $mediaItems = [];
        foreach ($request->file('files') as $index => $file) {
            /** @var UploadedFile $file */
            $mimeType = $file->getMimeType() ?: 'application/octet-stream';
            $mediaType = Str::startsWith($mimeType, 'video/') ? 'video' : 'image';
            $path = $file->store($directory, $disk);

            $media = PostMedia::query()->create([
                'post_id' => $post->id,
                'media_type' => $mediaType,
                'title' => $request->input("files.{$index}.title")
                    ?: $request->input('title')
                    ?: $file->getClientOriginalName(),
                'original_name' => $file->getClientOriginalName(),
                'file_path' => $path,
                'disk' => $disk,
                'caption' => $request->input('caption'),
                'alt_text' => $request->input('alt_text'),
                'mime_type' => $mimeType,
                'size' => $file->getSize(),
                'sort_order' => $maxSortOrder + $index + 1,
            ]);

            $mediaItems[] = new PostMediaResource($media);
        }

        return response()->json([
            'data' => $mediaItems,
        ], Response::HTTP_CREATED);
    }

    /**
     * Create a temporary draft for preview purposes.
     * Temporary drafts auto-expire after 30 minutes and are cleaned up automatically.
     */
    public function createTempDraft(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'body' => ['nullable', 'string'],
            'category' => ['nullable', 'in:news,information,announcement'],
        ]);

        $tempDraft = Post::query()->create([
            'title' => $validated['title'] ?? 'Tanpa Judul',
            'content' => $validated['body'] ?? '',
            'type_category' => $validated['category'] ?? 'news',
            'post_type' => 'post',
            'status' => 'draft',
            'is_temporary' => true,
            'temp_expires_at' => now()->addMinutes(30),
            'author_id' => $request->user()->id,
        ]);

        return response()->json([
            'data' => new PostResource($tempDraft),
        ], Response::HTTP_CREATED);
    }
}
