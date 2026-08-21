<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\Post;
use Illuminate\Support\Facades\URL;

final class PreviewUrl
{
    /**
     * Frontend preview URL carrying the API signature params, valid 15 min.
     */
    public static function for(Post $post, string $plural): string
    {
        $frontendBase = rtrim(config('app.frontend_url', 'http://localhost:3000'), '/');

        $apiSignedUrl = URL::temporarySignedRoute(
            'api.v1.public.previews.'.$plural,
            now()->addMinutes(15)->timestamp,
            ['post' => $post->id],
        );

        parse_str(parse_url($apiSignedUrl, PHP_URL_QUERY) ?? '', $params);

        return $frontendBase.'/preview/'.$plural.'/'.$post->id
            .'?expires='.($params['expires'] ?? '')
            .'&signature='.($params['signature'] ?? '');
    }
}
