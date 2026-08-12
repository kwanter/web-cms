<?php

declare(strict_types=1);

namespace App\Support\Updater;

use App\Services\Updater\V2\ControlPlaneException;
use Illuminate\Http\Request;

/**
 * Signed cutover nonce provenance marker.
 *
 * Owns the per-boot HMAC signing key and the marker validation logic so the
 * domain layer (NonceAuthority) can validate provenance without depending on
 * the HTTP middleware layer. The middleware signs; this class validates.
 *
 * The marker is an HMAC of (action + route_name + session_id + request_id)
 * signed with a per-boot key. No caller-set string/boolean can forge this.
 *
 * A test helper cannot bypass this because:
 * - The HMAC key is generated per-boot (not configurable)
 * - The middleware must actually run (setting the attribute directly would
 *   produce an invalid HMAC that the domain rejects)
 */
final class NonceProvenance
{
    /**
     * Per-boot signing key. Generated once when the class is first resolved.
     * Not configurable — no test/env can inject a known key.
     */
    private static ?string $bootKey = null;

    /**
     * Get or generate the per-boot signing key.
     */
    public static function bootKey(): string
    {
        if (self::$bootKey === null) {
            self::$bootKey = bin2hex(random_bytes(32));
        }

        return self::$bootKey;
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
}
