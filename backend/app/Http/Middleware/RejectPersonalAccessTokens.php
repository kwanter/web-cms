<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Restrict interactive CMS SPA routes to stateful browser sessions.
 *
 * Machine-to-machine Sanctum Personal Access Tokens (such as the office-LAN
 * `sipp:push` runner credential) must never authenticate interactive auth or
 * admin routes, even when the caller supplies a matching Origin header.
 */
final class RejectPersonalAccessTokens
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        // Real DB-backed PersonalAccessToken instances come from Bearer auth
        // (Sanctum::actingAs test mocks have exists === false; session logins
        // carry a TransientToken).
        if ($token instanceof PersonalAccessToken && $token->exists) {
            return response()->json([
                'message' => 'Personal access tokens are not permitted on browser-session endpoints.',
            ], 403);
        }

        return $next($request);
    }
}
