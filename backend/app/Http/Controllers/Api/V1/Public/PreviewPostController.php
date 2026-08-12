<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicPostResource;
use App\Models\Post;
use Illuminate\Http\JsonResponse;

class PreviewPostController extends Controller
{
    public function __invoke(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'post', 404);

        return response()->json([
            'post' => PublicPostResource::make($post->load('media', 'author'))->resolve(),
            'related' => PublicPostResource::collection(
                Post::query()
                    ->published()
                    ->where('id', '!=', $post->id)
                    ->where('type_category', $post->type_category)
                    ->latest('published_at')
                    ->limit(3)
                    ->get()
            )->resolve(),
        ]);
    }
}
