<?php

namespace App\Http\Controllers\Api\V1\Admin;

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
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

class PageController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $pages = Post::query()
            ->where('post_type', 'page')
            ->when(
                $request->filled('status'),
                fn ($query) => $query->where('status', $request->string('status')->value())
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
            'data' => PostResource::collection($pages->items()),
            'links' => [
                'first' => $pages->url(1),
                'last' => $pages->url($pages->lastPage()),
                'prev' => $pages->previousPageUrl(),
                'next' => $pages->nextPageUrl(),
            ],
            'meta' => [
                'current_page' => $pages->currentPage(),
                'from' => $pages->firstItem(),
                'last_page' => $pages->lastPage(),
                'links' => $pages->linkCollection()->toArray(),
                'path' => $pages->path(),
                'per_page' => $pages->perPage(),
                'to' => $pages->lastItem(),
                'total' => $pages->total(),
            ],
        ]);
    }

    public function store(StorePostRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $validated['post_type'] = 'page';
        $validated['type_category'] = null;
        // Auto-assign the authenticated user as author
        $validated['author_id'] = $request->user()->id;
        $validated = $this->normalizePublicationData($validated);

        $page = Post::query()->create($validated);

        return response()->json(
            PostResource::make($page->load('author')),
            Response::HTTP_CREATED
        );
    }

    public function show(Post $page): PostResource
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

        return PostResource::make($page->load('author'));
    }

    public function update(UpdatePostRequest $request, Post $page): JsonResponse
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

        $this->authorize('update', $page);

        $validated = $request->validated();
        $validated['type_category'] = null;
        $validated = $this->normalizePublicationData($validated, $page);

        $oldContent = $page->content;
        $page->update($validated);

        // If content changed during this update, diff it against tracked
        // PostMedia and clean up orphans. Use wasChanged() (not isDirty()):
        // isDirty() is always false after update() because Eloquent clears
        // dirty state during the write. See laravel-review-anti-slop-bugs.md.
        if ($page->wasChanged('content') && $oldContent !== null) {
            $cleanup = app(PostMediaCleanupService::class);
            $filePaths = $cleanup->extractFilePathsFromContent((string) $page->content);
            $orphans = $cleanup->findOrphansByFilePaths($page, $filePaths);
            foreach ($orphans as $media) {
                $cleanup->deleteMediaAndFile($media);
            }
        }

        return response()->json(
            PostResource::make($page->load('author'))
        );
    }

    /**
     * Upload a file as an inline attachment embedded in the rich text editor.
     * Stores the file and creates a PostMedia record so the backend can track
     * it for future cleanup when the file is removed from the content.
     */
    public function uploadInlineAttachment(Request $request, Post $page): JsonResponse
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

        $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,zip,txt,csv,jpg,jpeg,png,gif,webp,mp3,mp4,webm', 'max:51200'],
            'title' => ['nullable', 'string', 'max:255'],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $disk = config('filesystems.default', 'public');
        $directory = 'posts/'.$page->id.'/attachments';
        $path = $file->store($directory, $disk);

        $mimeType = $file->getMimeType() ?: 'application/octet-stream';
        $maxSortOrder = $page->media()->max('sort_order') ?? 0;

        $media = PostMedia::query()->create([
            'post_id' => $page->id,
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

    public function destroy(Post $page): JsonResponse
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

        $this->authorize('delete', $page);

        $page->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    public function preview(Post $page): JsonResponse
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

        $frontendBase = rtrim(config('app.frontend_url', 'http://localhost:3000'), '/');
        $expiresAt = now()->addMinutes(15)->timestamp;

        // Generate signed URL for API endpoint to get signature params
        $apiSignedUrl = URL::temporarySignedRoute(
            'api.v1.public.previews.pages',
            $expiresAt,
            ['post' => $page->id]
        );

        // Extract signature params from API URL
        $parsed = parse_url($apiSignedUrl);
        parse_str($parsed['query'] ?? '', $params);

        // Build frontend preview URL with same signature params
        $previewUrl = $frontendBase.'/preview/pages/'.$page->id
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
}
