<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Routing\UrlGenerator;

final class PreviewUrl
{
    /**
     * Frontend preview URL carrying the API signature params, valid 15 min.
     */
    public static function for(Post $post, string $plural): string
    {
        $frontendBase = rtrim(config('app.frontend_url', 'http://localhost:3000'), '/');

        $publicApiBase = rtrim(config('app.url'), '/');
        $publicRequest = Request::create($publicApiBase);
        $generator = clone app(UrlGenerator::class);
        // Reset the cloned route cache as well as the host/scheme caches. A
        // warmed RouteUrlGenerator must not retain the shared CMS generator.
        $generator->setRequest($publicRequest);
        $generator->useOrigin($publicApiBase);
        $generator->forceScheme($publicRequest->getScheme());

        $apiSignedUrl = $generator->temporarySignedRoute(
            'api.v1.public.previews.'.$plural,
            now()->addMinutes(15),
            ['post' => $post->id],
        );

        parse_str(parse_url($apiSignedUrl, PHP_URL_QUERY) ?? '', $params);

        return $frontendBase.'/preview/'.$plural.'/'.$post->id
            .'?expires='.($params['expires'] ?? '')
            .'&signature='.($params['signature'] ?? '');
    }
}
