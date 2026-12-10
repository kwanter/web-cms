<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SetCacheHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if ($request->isMethod('GET') && $response->isSuccessful() && ! str_contains($request->path(), 'previews')) {
            $response->headers->set('Cache-Control', 'public, max-age=60');
            // s-maxage disables stale-while-revalidate and stale-if-error at Cloudflare,
            // so the edge policy travels in the header only Cloudflare reads.
            $response->headers->set('Cloudflare-CDN-Cache-Control', 'public, max-age=300, stale-while-revalidate=300, stale-if-error=86400');
        }

        return $response;
    }
}
