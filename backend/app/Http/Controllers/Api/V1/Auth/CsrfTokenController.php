<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Issue the active session CSRF token as JSON for the cross-subdomain CMS SPA.
 *
 * Host-only cookies on the CMS API host cannot be read via document.cookie
 * on the CMS frontend host; callers fetch this endpoint with credentials and
 * exact Origin enforcement (EnsureApiHost + RequireCmsOrigin + CORS) and send
 * the returned token in X-CSRF-TOKEN.
 */
class CsrfTokenController
{
    public function __invoke(Request $request): JsonResponse
    {
        return response()
            ->json(['csrf_token' => $request->session()->token()])
            ->header('Cache-Control', 'private, no-store, max-age=0, must-revalidate')
            ->header('Cloudflare-CDN-Cache-Control', 'no-store');
    }
}
