<?php

declare(strict_types=1);

namespace Tests\Feature\Middleware;

use App\Support\ApiSignature\CanonicalQuery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Tests\TestCase;

final class ValidateApiSignatureQueryBindingTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, string>
     */
    private function sign(string $uri, bool $bindQuery): array
    {
        $timestamp = Date::now()->getTimestamp();
        $parts = parse_url($uri);
        $path = '/'.ltrim($parts['path'] ?? $uri, '/');
        $rawQuery = $parts['query'] ?? '';
        $bodyHash = hash('sha256', '');

        $material = $bindQuery
            ? [(string) $timestamp, 'GET', $path, CanonicalQuery::canonicalize($rawQuery), $bodyHash]
            : [(string) $timestamp, 'GET', $path, $bodyHash];

        return [
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => hash_hmac('sha256', implode('.', $material), (string) config('app.api_shared_secret')),
            'Accept' => 'application/json',
        ];
    }

    public function test_off_mode_accepts_unbound_and_rejects_bound(): void
    {
        config(['app.legacy_signature_query_binding' => 'off']);

        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', false))->assertOk();
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', true))->assertStatus(401);
    }

    public function test_dual_mode_accepts_both(): void
    {
        config(['app.legacy_signature_query_binding' => 'dual']);

        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', false))->assertOk();
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', true))->assertOk();
    }

    public function test_on_mode_rejects_unbound_and_accepts_bound(): void
    {
        config(['app.legacy_signature_query_binding' => 'on']);

        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', false))->assertStatus(401);
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', true))->assertOk();
    }

    public function test_unknown_mode_fails_closed(): void
    {
        config(['app.legacy_signature_query_binding' => 'typo']);

        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', true))
            ->assertStatus(500);
    }

    public function test_bound_signature_does_not_transfer_to_another_query(): void
    {
        config(['app.legacy_signature_query_binding' => 'on']);
        $signed = $this->sign('/api/v1/public/search?q=pidana', true);

        $this->get('/api/v1/public/search?q=perdata', $signed)->assertStatus(401);
    }
}
