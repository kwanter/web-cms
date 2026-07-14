<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Services\Updater\V2\ControlPlaneException;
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
 * The domain layer validates the signature — not just presence.
 *
 * A test helper cannot bypass this because:
 * - The HMAC key is generated per-boot (not configurable)
 * - The middleware must actually run (setting the attribute directly would
 *   produce an invalid HMAC that the domain rejects)
 */
final class CutoverNonceProvenance
{
    /**
     * Per-boot signing key. Generated once when the class is first resolved.
     * Not configurable — no test/env can inject a known key.
     */
    private static ?string $bootKey = null;

    public function handle(Request $request, Closure $next, string $action): Response
    {
        $key = self::bootKey();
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

    /**
     * Validate the provenance marker on a request. Called by the domain layer.
     * Returns the validated action AND the authenticated session ID that was
     * captured when the middleware ran (HMAC-signed, tamper-proof).
     *
     * @return array{action: string, session_id: string}
     *
     * @throws ControlPlaneException
     */
    public static function validateProvenance(Request $request, ?string $expectedAction = null): array
    {
        $marker = $request->attributes->get('cutover_nonce_provenance');
        if (! is_array($marker) || ! isset($marker['action'], $marker['route'], $marker['session_id'], $marker['signature'])) {
            throw new ControlPlaneException(
                'Nonce authority requires a dedicated cutover POST route with CSRF-validated provenance; direct invocation is refused.',
            );
        }

        $key = self::bootKey();
        $payload = implode('|', [$marker['action'], $marker['route'], $marker['session_id'], spl_object_id($request)]);
        $expectedSig = hash_hmac('sha256', $payload, $key);

        if (! hash_equals($expectedSig, (string) $marker['signature'])) {
            throw new ControlPlaneException(
                'Nonce provenance signature is invalid; the request did not pass through CSRF-validated cutover middleware.',
            );
        }

        // Validate the exact expected action.
        $action = (string) $marker['action'];
        if ($expectedAction !== null && ! hash_equals($expectedAction, $action)) {
            throw new ControlPlaneException(
                "Nonce route provenance action mismatch: expected {$expectedAction}, got {$action}.",
            );
        }

        // Return both the action and the session ID that was signed at middleware time.
        // The caller uses THIS session ID for HMAC — it's the one authenticated by
        // the Filament session middleware, tamper-proof via the HMAC signature.
        return ['action' => $action, 'session_id' => (string) $marker['session_id']];
    }

    /**
     * Get or generate the per-boot signing key.
     */
    private static function bootKey(): string
    {
        if (self::$bootKey === null) {
            self::$bootKey = bin2hex(random_bytes(32));
        }

        return self::$bootKey;
    }
}
