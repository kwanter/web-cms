<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicPostResource;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PostController extends Controller
{
    use CachesPublicResponses;

    /**
     * Flat LengthAwarePaginator::toArray() envelope; items are
     * PublicPostResource without categories/tags (not loaded on index).
     *
     * @return array{current_page: int, data: array<int, array{id: int, author_id: ?int, title: string, slug: string, excerpt: ?string, content: ?string, featured_image_path: ?string, video_url: ?string, post_type: string, type_category: ?string, status: string, seo_title: ?string, seo_description: ?string, published_at: ?string, created_at: ?string, updated_at: ?string, deleted_at: ?string, author: ?array{id: int, nip: string, name: string, role: string, is_active: bool, last_login_at: ?string, created_at: ?string, updated_at: ?string}, media: array<int, array{id: int, post_id: int, media_type: string, original_name: ?string, title: ?string, file_path: ?string, disk: string, embed_url: ?string, caption: ?string, alt_text: ?string, mime_type: ?string, size: ?int, is_active: bool, sort_order: int, sync_to_gallery: bool, metadata: ?array<mixed>, created_at: ?string, updated_at: ?string}>}>, first_page_url: string, from: ?int, last_page: int, last_page_url: string, links: array<int, array{url: ?string, label: string, page: ?int, active: bool}>, next_page_url: ?string, path: string, per_page: int, prev_page_url: ?string, to: ?int, total: int}
     */
    public function index(Request $request): JsonResponse
    {
        $params = [
            'page' => $request->integer('page', 1),
            'category' => $request->string('category')->value(),
        ];

        $posts = $this->cachePublicly('posts:index', function () use ($request) {
            $paginator = Post::query()
                ->published()
                ->where('post_type', 'post')
                ->when(
                    $request->string('category')->isNotEmpty(),
                    fn ($query) => $query->where(fn ($q) => $q
                        ->where('type_category', $request->string('category')->value())
                        ->orWhereHas('categories', fn ($c) => $c->where('name', $request->string('category')->value())))
                )
                ->with(['media', 'author'])
                ->latest('published_at')
                ->paginate(9);

            $paginator->through(fn (Post $post) => PublicPostResource::make($post));

            return $paginator->toArray();
        }, $params);

        return response()->json($posts);
    }

    /**
     * @return array{post: array{id: int, author_id: ?int, title: string, slug: string, excerpt: ?string, content: ?string, featured_image_path: ?string, video_url: ?string, post_type: string, type_category: ?string, status: string, seo_title: ?string, seo_description: ?string, published_at: ?string, created_at: ?string, updated_at: ?string, deleted_at: ?string, author: ?array{id: int, nip: string, name: string, role: string, is_active: bool, last_login_at: ?string, created_at: ?string, updated_at: ?string}, media: array<int, array{id: int, post_id: int, media_type: string, original_name: ?string, title: ?string, file_path: ?string, disk: string, embed_url: ?string, caption: ?string, alt_text: ?string, mime_type: ?string, size: ?int, is_active: bool, sort_order: int, sync_to_gallery: bool, metadata: ?array<mixed>, created_at: ?string, updated_at: ?string}>, categories: array<int, string>, tags: array<int, string>}, related: array<int, array{id: int, author_id: ?int, title: string, slug: string, excerpt: ?string, content: ?string, featured_image_path: ?string, video_url: ?string, post_type: string, type_category: ?string, status: string, seo_title: ?string, seo_description: ?string, published_at: ?string, created_at: ?string, updated_at: ?string, deleted_at: ?string, media: array<int, array{id: int, post_id: int, media_type: string, original_name: ?string, title: ?string, file_path: ?string, disk: string, embed_url: ?string, caption: ?string, alt_text: ?string, mime_type: ?string, size: ?int, is_active: bool, sort_order: int, sync_to_gallery: bool, metadata: ?array<mixed>, created_at: ?string, updated_at: ?string}>}>}
     */
    public function show(Post $post): JsonResponse
    {
        abort_unless(
            $post->post_type === 'post'
            && $post->status === 'published'
            && ($post->published_at === null || $post->published_at <= now()),
            404
        );

        $data = $this->cachePublicly('posts:show:'.$post->slug, function () use ($post) {
            return [
                'post' => PublicPostResource::make($post->load(['media', 'author', 'categories', 'tags']))->resolve(),
                'related' => PublicPostResource::collection(
                    Post::query()
                        ->published()
                        ->where('id', '!=', $post->id)
                        ->where('type_category', $post->type_category)
                        ->with('media')
                        ->latest('published_at')
                        ->limit(3)
                        ->get()
                )->resolve(),
            ];
        });

        return response()->json($data);
    }
}
