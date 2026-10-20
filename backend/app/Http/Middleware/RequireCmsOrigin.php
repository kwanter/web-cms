<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\AuthOriginConfig;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Require the exact CMS SPA Origin on stateful browser-session endpoints. */
final class RequireCmsOrigin
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $this->isStatefulCmsEndpoint($request)) {
            return $next($request);
        }

        $origin = $request->headers->get('Origin');
        $expectedOrigin = AuthOriginConfig::cmsFrontendUrl();

        if ($expectedOrigin === null || $origin !== $expectedOrigin) {
            abort(403, 'A valid CMS Origin is required for browser-session authentication.');
        }

        return $next($request);
    }

    private function isStatefulCmsEndpoint(Request $request): bool
    {
        return $request->is('sanctum/csrf-cookie')
            || $request->is('api/v1/auth/*')
            || $request->is('api/v1/admin/*');
    }
}
