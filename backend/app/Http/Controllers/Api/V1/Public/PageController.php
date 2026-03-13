<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Post;
use Illuminate\Http\JsonResponse;

class PageController extends Controller
{
    public function __invoke(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'page' && $post->status === 'published', 404);

        return response()->json([
            'page' => $post->load('media', 'author'),
        ]);
    }
}
