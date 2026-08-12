<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicPostResource;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PostController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $posts = Post::query()
            ->published()
            ->where('post_type', 'post')
            ->when(
                $request->string('category')->isNotEmpty(),
                fn ($query) => $query->where('type_category', $request->string('category')->value())
            )
            ->with(['media', 'author'])
            ->latest('published_at')
            ->paginate(9);

        // Keep paginator top-level keys (current_page, per_page, ...) — wire-shape stable.
        $posts->through(fn (Post $post) => PublicPostResource::make($post));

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

        return response()->json([
            'post' => PublicPostResource::make($post->load('media', 'author'))->resolve(),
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
        ]);
    }
}
