<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Removes server-disclosure headers (X-Powered-By) from responses.
 * Complements server-level expose_php = Off which may not be configurable
 * on shared hosting (AUD-08).
 */
class StripServerHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        return tap($next($request), function (Response $response): void {
            $response->headers->remove('X-Powered-By');
        });
    }
}
