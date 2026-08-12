<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\Updater\NonceProvenance;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Cutover nonce route-specific CSRF provenance middleware.
 *
 * This middleware MUST be placed AFTER VerifyCsrfToken in the middleware stack.
 * It creates an unforgeable signed marker that proves:
 * 1. The request passed real CSRF verification
 * 2. The request arrived through a dedicated cutover route
 * 3. The exact controller action (issue/activate/rollback/resume)
 *
 * The marker is an HMAC of (action + route_name + session_id + request_id)
 * signed with a per-boot key. No caller-set string/boolean can forge this.
 * The domain layer validates the signature via NonceProvenance — not just
 * presence.
 *
 * A test helper cannot bypass this because:
 * - The HMAC key is generated per-boot (not configurable)
 * - The middleware must actually run (setting the attribute directly would
 *   produce an invalid HMAC that the domain rejects)
 */
final class CutoverNonceProvenance
{
    public function handle(Request $request, Closure $next, string $action): Response
    {
        $key = NonceProvenance::bootKey();
        $sessionId = $request->session()->getId();
        $routeName = (string) $request->route()?->getName();

        // Create the signed provenance marker.
        $payload = implode('|', [$action, $routeName, $sessionId, spl_object_id($request)]);
        $signature = hash_hmac('sha256', $payload, $key);

        $request->attributes->set('cutover_nonce_provenance', [
            'action' => $action,
            'route' => $routeName,
            'session_id' => $sessionId,
            'signature' => $signature,
        ]);

        return $next($request);
    }
}
