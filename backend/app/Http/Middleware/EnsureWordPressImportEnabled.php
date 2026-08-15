<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

// Round-7: fossilized one-shot WordPress migration tooling. Routes behind
// this 404 unless WORDPRESS_IMPORT_ENABLED=true (config services.wordpress.import_enabled).
class EnsureWordPressImportEnabled
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless(config('services.wordpress.import_enabled'), 404);

        return $next($request);
    }
}
