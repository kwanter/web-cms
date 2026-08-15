<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Concerns\BuildsPaginationEnvelope;
use App\Http\Controllers\Concerns\NormalizesPublicationData;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StorePostRequest;
use App\Http\Requests\Api\V1\Admin\UpdatePostRequest;
use App\Http\Resources\Api\V1\Admin\PostResource;
use App\Models\Post;
use App\Services\PostMediaCleanupService;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

class PostController extends Controller
{
    use BuildsPaginationEnvelope;
    use NormalizesPublicationData;

    public function __construct(
        protected PostMediaCleanupService $mediaCleanup,
    ) {}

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
            ->with(['author', 'categories', 'tags'])
            ->latest('published_at')
            ->latest('created_at')
            ->paginate(15);

        $counts = Post::query()
            ->where('post_type', 'post')
            ->groupBy('status')
            ->pluck(DB::raw('COUNT(*)'), 'status');

        $envelope = $this->buildPaginationEnvelope($posts);

        return response()->json([
            'data' => PostResource::collection($posts->items()),
            'links' => $envelope['links'],
            'meta' => [
                ...$envelope['meta'],
                'counts' => [
                    'published' => (int) ($counts['published'] ?? 0),
                    'draft' => (int) ($counts['draft'] ?? 0),
                    'scheduled' => (int) ($counts['scheduled'] ?? 0),
                ],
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

        if (array_key_exists('categories', $validated) || array_key_exists('tags', $validated)) {
            $post->syncTaxonomy($validated['categories'] ?? [], $validated['tags'] ?? []);
        }

        return PostResource::make($post->load(['author', 'categories', 'tags']))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Post $post): PostResource
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        return PostResource::make($post->load(['author', 'media', 'categories', 'tags']));
    }

    public function update(UpdatePostRequest $request, Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $this->authorize('update', $post);

        $oldContent = $post->content;
        $validated = $request->validated();
        $post->update($this->normalizePublicationData($validated, $post));

        // If content changed during this update, diff it against tracked
        // PostMedia and clean up orphans. Use wasChanged() (not isDirty()):
        // isDirty() is always false after update() because Eloquent clears
        // dirty state during the write. See laravel-review-anti-slop-bugs.md.
        $this->mediaCleanup->cleanupOrphanedContentMedia($post, $oldContent);

        if (array_key_exists('categories', $validated) || array_key_exists('tags', $validated)) {
            $post->syncTaxonomy($validated['categories'] ?? [], $validated['tags'] ?? []);
        }

        return PostResource::make($post->load(['author', 'categories', 'tags']))->response();
    }

    public function destroy(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $this->authorize('delete', $post);

        $post->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    /**
     * Restore a soft-deleted post; PostObserver::restored re-cascades the
     * gallery items soft-deleted with it.
     */
    public function restore(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', Response::HTTP_NOT_FOUND);

        $this->authorize('restore', $post);

        $post->restore();

        return PostResource::make($post->load(['author', 'categories', 'tags']))->response();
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
}
