<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Post;
use Illuminate\Http\JsonResponse;

class PreviewPostController extends Controller
{
    public function __invoke(Post $post): JsonResponse
    {
        abort_unless(request()->hasValidSignature(), 403);
        abort_unless($post->post_type === 'post', 404);
        abort_unless($post->status === 'published' || $post->isTemporary(), 404);

        return response()->json([
            'post' => $post->load('media', 'author'),
            'related' => Post::query()
                ->published()
                ->where('id', '!=', $post->id)
                ->where('type_category', $post->type_category)
                ->latest('published_at')
                ->limit(3)
                ->get(),
        ]);
    }
}
