<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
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
            'post' => $post->load('media', 'author'),
            'related' => Post::query()
                ->published()
                ->where('id', '!=', $post->id)
                ->where('type_category', $post->type_category)
                ->with('media')
                ->latest('published_at')
                ->limit(3)
                ->get(),
        ]);
    }
}
