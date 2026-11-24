<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\SippPushToken;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Require a Sanctum Personal Access Token carrying the SIPP push ability.
 *
 * Keeps the stateless push-import endpoints bound to authorized push tokens
 * and rejects browser-session requests or tokens lacking the push ability.
 */
final class RequireSippPushAbility
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        // Literal ability membership check (not $user->tokenCan(), which treats
        // '*' as a wildcard; see SippPushToken).
        if (! $token instanceof PersonalAccessToken || ! in_array(SippPushToken::ABILITY, (array) $token->abilities, true)) {
            return response()->json([
                'message' => 'A valid SIPP push token ability is required.',
            ], 403);
        }

        return $next($request);
    }
}
