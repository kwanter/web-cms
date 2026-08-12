<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicPostResource;
use App\Models\Post;
use Illuminate\Http\JsonResponse;

class PreviewPageController extends Controller
{
    public function __invoke(Post $post): JsonResponse
    {
        abort_unless($post->post_type === 'page', 404);

        return response()->json([
            'page' => PublicPostResource::make($post->load('media', 'author'))->resolve(),
        ]);
    }
}
