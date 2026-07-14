<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Test-only middleware that stabilizes session IDs across HTTP test requests.
 *
 * Laravel's test HTTP client does not reliably persist session cookies between
 * requests (EncryptCookies does not decrypt test-added cookies, and sessions
 * regenerate per-request). Real browsers carry the session cookie, so the same
 * operator's issue→activate flow shares one session.
 *
 * This middleware runs FIRST (before EncryptCookies and StartSession). When a
 * request carries an `X-Test-Session-Id` header, it injects the raw session ID
 * into the request cookies. StartSession then reads it and loads the correct
 * session from the shared session store — exactly as a browser cookie would.
 *
 * To avoid EncryptCookies corrupting the raw value, the test also disables
 * EncryptCookies (see InteractsWithBrowserSession). The middleware is harmless
 * in production (no header → no-op) and registered only in test bootstrap.
 *
 * This does NOT forge CSRF or route provenance:
 * - VerifyCsrfToken still validates the real token
 * - CutoverNonceProvenance still validates the signed route/action marker
 * - Filament Authenticate still validates the authenticated admin_it user
 */
final class StabilizeSessionForTesting
{
    public function handle(Request $request, Closure $next): Response
    {
        $testSessionId = (string) $request->headers->get('X-Test-Session-Id', '');
        if ($testSessionId !== '') {
            $cookieName = (string) config('session.cookie', 'laravel_session');
            // Inject the raw session ID so StartSession picks it up.
            $request->cookies->set($cookieName, $testSessionId);
        }

        return $next($request);
    }
}
