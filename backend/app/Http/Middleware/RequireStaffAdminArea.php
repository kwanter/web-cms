<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireStaffAdminArea
{
    /**
     * Limit staff_humas to content areas explicitly approved for the role.
     * admin_it access and per-resource policies remain unchanged.
     *
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->role !== 'staff_humas') {
            return $next($request);
        }

        $prefix = 'api/v1/admin/';
        $path = $request->path();

        if (! str_starts_with($path, $prefix)) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $area = explode('/', substr($path, strlen($prefix)), 2)[0];

        if ($area === 'uploads') {
            $allowedUploads = [
                'api/v1/admin/uploads/image',
                'api/v1/admin/uploads/attachment',
            ];

            if ($request->isMethod('POST') && in_array($path, $allowedUploads, true)) {
                return $next($request);
            }

            return response()->json(['message' => 'Forbidden.'], 403);
        }

        if (! in_array($area, ['posts', 'gallery', 'media-files', 'collections'], true)) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        if ($area === 'collections' && ! in_array($request->method(), ['GET', 'HEAD'], true)) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        return $next($request);
    }
}
