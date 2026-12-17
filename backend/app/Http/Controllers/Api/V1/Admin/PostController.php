<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Concerns\NormalizesPublicationData;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StorePostRequest;
use App\Http\Requests\Api\V1\Admin\UpdatePostRequest;
use App\Http\Resources\Api\V1\Admin\PostResource;
use App\Models\Post;
use App\Services\PostMediaCleanupService;
use App\Support\LikePattern;
use App\Support\PreviewUrl;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class PostController extends Controller
{
    use NormalizesPublicationData;

    public function __construct(
        protected PostMediaCleanupService $mediaCleanup,
    ) {}

    /**
     * post_type scope for this request, set per-route via ->defaults()
     * ('post' for /posts, 'page' for /pages).
     */
    private function postType(Request $request): string
    {
        return (string) $request->route('postType', 'post');
    }

    public function index(Request $request): JsonResponse
    {
        $type = $this->postType($request);
        $perPage = $request->filled('per_page')
            ? min(max($request->integer('per_page'), 1), 100)
            : 15;

        $posts = Post::query()
            ->where('post_type', $type)
            ->when(
                $request->boolean('trashed'),
                fn ($query) => $query->onlyTrashed(),
            )
            ->when(
                $request->filled('status'),
                fn ($query) => $query->where('status', $request->string('status')->value())
            )
            ->when(
                $type === 'post' && $request->filled('type_category'),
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
            ->with(Post::relationsFor($type))
            ->latest('published_at')
            ->latest('created_at')
            ->paginate($perPage);

        if ($type !== 'post' || $request->boolean('trashed')) {
            return PostResource::collection($posts)->response();
        }

        $counts = Post::query()
            ->where('post_type', 'post')
            ->when(
                $request->filled('type_category'),
                fn ($query) => $query->where('type_category', $request->string('type_category')->value())
            )
            ->groupBy('status')
            ->pluck(DB::raw('COUNT(*)'), 'status');

        return PostResource::collection($posts)
            ->additional(['meta' => ['counts' => [
                'published' => (int) ($counts['published'] ?? 0),
                'draft' => (int) ($counts['draft'] ?? 0),
                'scheduled' => (int) ($counts['scheduled'] ?? 0),
            ]]])
            ->response();
    }

    public function store(StorePostRequest $request): JsonResponse
    {
        $type = $this->postType($request);

        $validated = $request->validated();
        $validated['post_type'] = $type;
        if ($type !== 'post') {
            $validated['type_category'] = null;
        }
        // Auto-assign the authenticated user as author
        $validated['author_id'] = $request->user()->id;
        $validated = $this->normalizePublicationData($validated);

        $post = Post::query()->create($validated);

        if ($type === 'post' && (array_key_exists('categories', $validated) || array_key_exists('tags', $validated))) {
            $post->syncTaxonomy($validated['categories'] ?? [], $validated['tags'] ?? []);
        }

        return PostResource::make($post->load(Post::relationsFor($type)))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Clone a post or page as a fresh draft owned by the acting user. The
     * copy inherits content, excerpt, SEO and featured image, but never the
     * published state, featured flag, or gallery sync — those are
     * publishing side effects the operator should opt into again.
     */
    public function duplicate(Request $request, Post $post): JsonResponse
    {
        $type = $this->postType($request);
        abort_unless($post->post_type === $type, Response::HTTP_NOT_FOUND);
        // Duplicating redistributes content, so it follows update ownership
        // (staff may only duplicate their own posts), like preview does.
        $this->authorize('update', $post);

        $duplicate = DB::transaction(function () use ($post, $request, $type) {
            $copy = Post::query()->create([
                'title' => mb_substr($post->title.' (Salinan)', 0, 255),
                'slug' => $this->uniqueDuplicateSlug($post->slug.'-salinan'),
                'author_id' => (int) $request->user()->id,
                'excerpt' => $post->excerpt,
                'content' => $post->content,
                'post_type' => $type,
                'type_category' => $post->type_category,
                'status' => 'draft',
                'featured_image_path' => $post->featured_image_path,
                'featured_image_disk' => $post->featured_image_disk,
                'video_url' => $post->video_url,
                'sync_to_gallery' => false,
                'is_featured' => false,
                'seo_title' => $post->seo_title,
                'seo_description' => $post->seo_description,
                'published_at' => null,
                'is_temporary' => $post->is_temporary,
                'temp_expires_at' => $post->temp_expires_at,
                'media_items' => $post->media_items,
            ]);

            // Content media tracking must follow the copy. Without these rows the
            // orphan-cleanup pass treats the copy's embedded files as untracked
            // and would delete uploads the original still renders.
            foreach ($post->media as $media) {
                $copy->media()->create($media->only([
                    'media_type', 'file_path', 'original_name', 'title', 'disk',
                    'embed_url', 'caption', 'alt_text', 'mime_type', 'size',
                    'sync_to_gallery', 'sort_order',
                ]));
            }

            if ($type === 'post') {
                $copy->syncTaxonomy(
                    $post->categories->pluck('name')->all(),
                    $post->tags->pluck('name')->all(),
                );
            }

            return $copy;
        });

        return PostResource::make($duplicate->load(Post::relationsFor($type)))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /** First free "-salinan" variant of the base slug, soft-deleted rows included. */
    private function uniqueDuplicateSlug(string $base): string
    {
        $slug = $base;
        $suffix = 2;
        while (Post::withTrashed()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$suffix;
            $suffix++;
        }

        return $slug;
    }

    public function show(Request $request, Post $post): PostResource
    {
        $type = $this->postType($request);
        abort_unless($post->post_type === $type, Response::HTTP_NOT_FOUND);

        return PostResource::make($post->load(Post::relationsFor($type, withMedia: true)));
    }

    public function update(UpdatePostRequest $request, Post $post): JsonResponse
    {
        $type = $this->postType($request);
        abort_unless($post->post_type === $type, Response::HTTP_NOT_FOUND);

        $this->authorize('update', $post);

        $oldContent = $post->content;
        $validated = $request->validated();
        if ($type !== 'post') {
            $validated['type_category'] = null;
        }
        $post->update($this->normalizePublicationData($validated, $post));

        // If content changed during this update, diff it against tracked
        // PostMedia and clean up orphans. Use wasChanged() (not isDirty()):
        // isDirty() is always false after update() because Eloquent clears
        // dirty state during the write. See laravel-review-anti-slop-bugs.md.
        $this->mediaCleanup->cleanupOrphanedContentMedia($post, $oldContent);

        if ($type === 'post' && (array_key_exists('categories', $validated) || array_key_exists('tags', $validated))) {
            $post->syncTaxonomy($validated['categories'] ?? [], $validated['tags'] ?? []);
        }

        return PostResource::make($post->load(Post::relationsFor($type)))->response();
    }

    public function destroy(Request $request, Post $post): JsonResponse
    {
        abort_unless($post->post_type === $this->postType($request), Response::HTTP_NOT_FOUND);

        $this->authorize('delete', $post);

        $post->delete();

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    /**
     * Restore a soft-deleted post; PostObserver::restored re-cascades the
     * gallery items soft-deleted with it.
     */
    public function restore(Request $request, Post $post): JsonResponse
    {
        abort_unless($post->post_type === $this->postType($request), Response::HTTP_NOT_FOUND);

        $this->authorize('restore', $post);

        $post->restore();

        // Type-aware relations: a restored page has no taxonomy to load. The
        // wire is unchanged (PostResource omits categories/tags for pages).
        return PostResource::make($post->load(Post::relationsFor($post->post_type)))->response();
    }

    public function preview(Request $request, Post $post): JsonResponse
    {
        $this->authorize('preview', $post);

        abort_unless($post->post_type === $this->postType($request), Response::HTTP_NOT_FOUND);

        $plural = $post->post_type === 'page' ? 'pages' : 'posts';

        return response()->json([
            'preview_url' => PreviewUrl::for($post, $plural),
        ]);
    }
}
