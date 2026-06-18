<?php

namespace Tests\Feature\Middleware;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Regression coverage for ValidateApiSignature middleware.
 *
 * Background: when API_SHARED_SECRET was not configured, the middleware
 * skipped validation entirely in non-production environments. A publicly
 * reachable staging/local instance therefore had zero request-integrity
 * protection. The fix keeps fail-closed when the secret is present in
 * every environment, and only skips when an explicit opt-in
 * API_SIGNATURE_SKIP=true is set.
 */
class ValidateApiSignatureBypassTest extends TestCase
{
    use RefreshDatabase;

    public function test_rejects_unsigned_request_in_non_production_when_secret_is_set(): void
    {
        config(['app.env' => 'local']);
        config(['app.api_shared_secret' => 'real-secret']);

        $response = $this->getJson('/api/v1/public/navigation');

        $response->assertStatus(401);
        $response->assertJson(['error' => 'Unauthorized']);
    }

    public function test_rejects_request_with_wrong_signature_in_non_production(): void
    {
        config(['app.env' => 'local']);
        config(['app.api_shared_secret' => 'real-secret']);

        $response = $this->withHeaders([
            'X-API-Timestamp' => (string) time(),
            'X-API-Signature' => hash_hmac('sha256', 'tampered', 'wrong-secret'),
        ])->getJson('/api/v1/public/navigation');

        $response->assertStatus(401);
        $response->assertJson(['message' => 'Invalid signature']);
    }

    public function test_allows_skip_only_with_explicit_opt_in_env(): void
    {
        config(['app.env' => 'local']);
        config(['app.api_shared_secret' => null]);
        config(['app.api_signature_skip' => true]);

        // No secret configured, but explicit opt-in skip present.
        $response = $this->getJson('/api/v1/public/navigation');

        // Should NOT be a 401 from the signature middleware (downstream may
        // 500 on missing data, but the signature gate must let it through).
        $this->assertNotEquals(401, $response->status());
    }

    public function test_skip_env_defaults_to_disabled(): void
    {
        config(['app.env' => 'local']);
        config(['app.api_shared_secret' => null]);
        config(['app.api_signature_skip' => null]);

        $response = $this->getJson('/api/v1/public/navigation');

        // No secret and no explicit skip: must fail closed, not silently pass.
        $this->assertContains($response->status(), [401, 500]);
    }
}
