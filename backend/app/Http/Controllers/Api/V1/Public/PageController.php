<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicPostResource;
use App\Models\Post;
use Illuminate\Http\JsonResponse;

class PageController extends Controller
{
    use CachesPublicResponses;

    public function __invoke(Post $post): JsonResponse
    {
        abort_unless(
            $post->post_type === 'page'
            && $post->status === 'published'
            && ($post->published_at === null || $post->published_at <= now()),
            404
        );

        $data = $this->cachePublicly('pages:show:'.$post->slug, function () use ($post) {
            return [
                'page' => PublicPostResource::make($post->load('media', 'author'))->resolve(),
            ];
        });

        return response()->json($data);
    }
}
