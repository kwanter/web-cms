<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicPostResource;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;

class PostController extends Controller
{
    use CachesPublicResponses;

    // Twelve cards fill the public grid at every breakpoint (1–4 columns).
    private const GRID_SIZE = 12;

    private const LEAD_CATEGORIES = ['berita', 'pengumuman', 'kegiatan', 'artikel', 'liputan', 'ucapan'];

    /**
     * Flat LengthAwarePaginator::toArray() envelope; items are
     * PublicPostResource without categories/tags (not loaded on index).
     *
     * @return array{current_page: int, data: array<int, array{id: int, author_id: ?int, title: string, slug: string, excerpt: ?string, content: ?string, featured_image_path: ?string, video_url: ?string, post_type: string, type_category: ?string, status: string, seo_title: ?string, seo_description: ?string, published_at: ?string, created_at: ?string, updated_at: ?string, deleted_at: ?string, author: ?array{id: int, nip: string, name: string, role: string, is_active: bool, last_login_at: ?string, created_at: ?string, updated_at: ?string}, media: array<int, array{media_type: string, file_path: ?string, title: ?string, mime_type: ?string, caption: ?string, alt_text: ?string, embed_url: ?string}>}>, first_page_url: string, from: ?int, last_page: int, last_page_url: string, links: array<int, array{url: ?string, label: string, page: ?int, active: bool}>, next_page_url: ?string, path: string, per_page: int, prev_page_url: ?string, to: ?int, total: int}
     */
    public function index(Request $request): JsonResponse
    {
        $params = [
            'page' => $request->integer('page', 1),
            'category' => $request->string('category')->value(),
        ];

        $posts = $this->cachePublicly('posts:index', function () use ($params) {
            $category = $params['category'];
            $query = Post::query()
                ->published()
                ->where('post_type', 'post')
                ->when(
                    $category !== '',
                    fn ($query) => $query->where(fn ($q) => $q
                        ->where('type_category', $category)
                        ->orWhereHas('categories', fn ($c) => $c->where('name', $category)))
                )
                ->with(['media', 'author'])
                ->latest('published_at')
                ->orderByDesc('id');

            if (! in_array($category, self::LEAD_CATEGORIES, true)) {
                $size = in_array($category, ['relaas', 'prestasi'], true) ? self::GRID_SIZE : 9;

                return $query->paginate($size)->appends($category === '' ? [] : ['category' => $category])
                    ->through(fn (Post $post) => PublicPostResource::make($post))->toArray();
            }

            // Page one includes a separate lead. Count only grid cards for page links.
            $page = LengthAwarePaginator::resolveCurrentPage();
            $total = $query->count();
            $size = self::GRID_SIZE + ($page === 1 ? 1 : 0);
            $offset = $page === 1 ? 0 : min($total, 1 + ($page - 1) * self::GRID_SIZE);
            $items = $query->offset($offset)->limit($size)->get();
            $paginator = new LengthAwarePaginator($items, max(0, $total - 1), self::GRID_SIZE, $page, [
                'path' => LengthAwarePaginator::resolveCurrentPath(),
            ]);
            $paginator->appends(['category' => $category]);
            $paginator->through(fn (Post $post) => PublicPostResource::make($post));

            return array_replace($paginator->toArray(), [
                'total' => $total,
                'per_page' => $size,
                'from' => $items->isEmpty() ? null : $offset + 1,
                'to' => $items->isEmpty() ? null : $offset + $items->count(),
            ]);
        }, $params);

        return response()->json($posts);
    }

    /**
     * @return array{post: array{id: int, author_id: ?int, title: string, slug: string, excerpt: ?string, content: ?string, featured_image_path: ?string, video_url: ?string, post_type: string, type_category: ?string, status: string, seo_title: ?string, seo_description: ?string, published_at: ?string, created_at: ?string, updated_at: ?string, deleted_at: ?string, author: ?array{id: int, nip: string, name: string, role: string, is_active: bool, last_login_at: ?string, created_at: ?string, updated_at: ?string}, media: array<int, array{media_type: string, file_path: ?string, title: ?string, mime_type: ?string, caption: ?string, alt_text: ?string, embed_url: ?string}>, categories: array<int, string>, tags: array<int, string>}, related: array<int, array{id: int, author_id: ?int, title: string, slug: string, excerpt: ?string, content: ?string, featured_image_path: ?string, video_url: ?string, post_type: string, type_category: ?string, status: string, seo_title: ?string, seo_description: ?string, published_at: ?string, created_at: ?string, updated_at: ?string, deleted_at: ?string, media: array<int, array{media_type: string, file_path: ?string, title: ?string, mime_type: ?string, caption: ?string, alt_text: ?string, embed_url: ?string}>}>}
     */
    public function show(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post' && $post->isPublished(), 404);

        $data = $this->cachePublicly('posts:show:'.$post->slug, function () use ($post) {
            return [
                'post' => PublicPostResource::make($post->load(Post::relationsFor('post', withMedia: true)))->resolve(),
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
