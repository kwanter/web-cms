<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StorePostRequest;
use App\Http\Requests\Api\V1\Admin\UpdatePostRequest;
use App\Http\Resources\Api\V1\Admin\PostResource;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
                fn ($query) => $query->where('title', 'like', '%' . $request->string('search')->value() . '%')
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

        $page = Post::query()->create($validated);

        return response()->json(
            PostResource::make($page->load('author')),
            Response::HTTP_CREATED
        );
    }

    public function show(Post $page): JsonResponse
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

        return response()->json(
            PostResource::make($page->load('author'))
        );
    }

    public function update(UpdatePostRequest $request, Post $page): JsonResponse
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

        $validated = $request->validated();
        $validated['type_category'] = null;

        $page->update($validated);

        return response()->json(
            PostResource::make($page->load('author'))
        );
    }

    public function destroy(Post $page): JsonResponse
    {
        abort_unless($page->post_type === 'page', Response::HTTP_NOT_FOUND);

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
        $previewUrl = $frontendBase . '/preview/pages/' . $page->id
            . '?expires=' . ($params['expires'] ?? '')
            . '&signature=' . ($params['signature'] ?? '');

        return response()->json([
            'preview_url' => $previewUrl,
        ]);
    }
}
