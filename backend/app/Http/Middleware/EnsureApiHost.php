<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\AuthOriginConfig;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Restrict an API route group to its canonical public or CMS host. */
final class EnsureApiHost
{
    public function handle(Request $request, Closure $next, ?string $surface = null): Response
    {
        $surface ??= $this->webSurface($request);

        if ($surface === null) {
            return $next($request);
        }

        $requestHost = strtolower($request->getHost());

        // Local development and PHPUnit share one loopback host for both APIs.
        if ((app()->environment('local') || app()->environment('testing'))
            && in_array($requestHost, ['localhost', '127.0.0.1', '::1'], true)) {
            return $next($request);
        }

        $expectedHost = match ($surface) {
            'public' => AuthOriginConfig::publicApiHost(),
            'cms' => AuthOriginConfig::cmsApiHost(),
            default => null,
        };

        if ($expectedHost === null || $requestHost !== strtolower($expectedHost)) {
            abort(404);
        }

        return $next($request);
    }

    /** Guard vendor-registered Sanctum and Livewire routes in the web group. */
    private function webSurface(Request $request): ?string
    {
        return $request->is('sanctum/csrf-cookie') || $request->is('livewire/*')
            ? 'cms'
            : null;
    }
}
