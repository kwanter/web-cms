<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireAdminRole
{
    /**
     * Handle an incoming request.
     *
     * Validates that the authenticated user has one of the allowed admin roles.
     * Pass an array of allowed roles via the middleware parameter.
     *
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if ($user === null) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        // Default to all admin roles if none specified
        $allowedRoles = $roles !== [] ? $roles : ['admin_it', 'staff_humas'];

        if (! $user->is_active || ! in_array($user->role, $allowedRoles, true)) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        return $next($request);
    }
}
