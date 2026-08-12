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
