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

    /**
     * @return array{page: array{id: int, author_id: ?int, title: string, slug: string, excerpt: ?string, content: ?string, featured_image_path: ?string, video_url: ?string, post_type: string, type_category: ?string, status: string, seo_title: ?string, seo_description: ?string, published_at: ?string, created_at: ?string, updated_at: ?string, deleted_at: ?string, author: ?array{id: int, nip: string, name: string, role: string, is_active: bool, last_login_at: ?string, created_at: ?string, updated_at: ?string}, media: array<int, array{id: int, post_id: int, media_type: string, original_name: ?string, title: ?string, file_path: ?string, disk: string, embed_url: ?string, caption: ?string, alt_text: ?string, mime_type: ?string, size: ?int, is_active: bool, sort_order: int, sync_to_gallery: bool, metadata: ?array<mixed>, created_at: ?string, updated_at: ?string}>}}
     */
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
