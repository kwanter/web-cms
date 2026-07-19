<?php

declare(strict_types=1);

namespace Tests\Feature\Middleware;

use App\Http\Middleware\ValidateApiSignature;
use App\Support\ApiSignature\CanonicalQuery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Date;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class ValidateApiSignatureBuildV1Test extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    private const RUNTIME = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

    private const BUILD = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'app.api_shared_secret' => self::RUNTIME,
            'app.api_build_shared_secret' => self::BUILD,
            'app.api_signature_skip' => false,
        ]);
    }

    public function test_build_v1_get_with_valid_signature_succeeds(): void
    {
        $response = $this->buildV1GetJson('/api/v1/public/navigation');
        $response->assertOk();
    }

    public function test_build_v1_binds_query_into_signature(): void
    {
        // Sign for category=news then request category=sports — must fail.
        $timestamp = time();
        $path = '/api/v1/public/posts';
        $canonical = CanonicalQuery::canonicalize('category=news');
        $bodyHash = hash('sha256', '');
        $stringToSign = implode('.', [
            (string) $timestamp,
            ValidateApiSignature::KEY_ID_BUILD_V1,
            'GET',
            $path,
            $canonical,
            $bodyHash,
        ]);
        $signature = hash_hmac('sha256', $stringToSign, self::BUILD);

        $response = $this->withHeaders([
            'X-API-Key-Id' => 'build-v1',
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
            'Accept' => 'application/json',
        ])->get('/api/v1/public/posts?category=sports');

        $response->assertStatus(401);
    }

    public function test_build_v1_rejects_post_even_with_valid_signature(): void
    {
        $timestamp = time();
        $path = '/api/v1/public/visitors';
        $body = json_encode(['path' => '/']);
        $bodyHash = hash('sha256', $body);
        $stringToSign = implode('.', [
            (string) $timestamp,
            'build-v1',
            'POST',
            $path,
            '',
            $bodyHash,
        ]);
        $signature = hash_hmac('sha256', $stringToSign, self::BUILD);

        $response = $this->call(
            'POST',
            '/api/v1/public/visitors',
            [],
            [],
            [],
            [
                'HTTP_X-API-Key-Id' => 'build-v1',
                'HTTP_X-API-Timestamp' => (string) $timestamp,
                'HTTP_X-API-Signature' => $signature,
                'HTTP_ACCEPT' => 'application/json',
                'CONTENT_TYPE' => 'application/json',
            ],
            $body,
        );

        $response->assertStatus(401);
        $response->assertJsonFragment(['message' => 'build-v1 accepts GET only']);
    }

    public function test_unknown_key_id_never_falls_back_to_legacy(): void
    {
        // Craft a signature that would be valid under legacy runtime rules.
        $timestamp = time();
        $path = '/api/v1/public/navigation';
        $bodyHash = hash('sha256', '');
        $legacy = implode('.', [(string) $timestamp, 'GET', $path, $bodyHash]);
        $signature = hash_hmac('sha256', $legacy, self::RUNTIME);

        $response = $this->withHeaders([
            'X-API-Key-Id' => 'unknown-v9',
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
            'Accept' => 'application/json',
        ])->get('/api/v1/public/navigation');

        $response->assertStatus(401);
        $response->assertJsonFragment(['message' => 'Unknown API key id']);
    }

    public function test_legacy_runtime_without_key_id_still_works(): void
    {
        $response = $this->signedGetJson('/api/v1/public/navigation');
        $response->assertOk();
    }

    public function test_build_v1_rejects_expired_timestamp(): void
    {
        Date::setTestNow(Date::createFromTimestamp(1_700_000_000));
        // 121 seconds in the past — outside build-v1 window.
        $response = $this->buildV1GetJson(
            '/api/v1/public/navigation',
            [],
            1_700_000_000 - 121,
        );
        $response->assertStatus(401);
        Date::setTestNow();
    }

    public function test_build_v1_accepts_timestamp_within_past_window(): void
    {
        Date::setTestNow(Date::createFromTimestamp(1_700_000_000));
        $response = $this->buildV1GetJson(
            '/api/v1/public/navigation',
            [],
            1_700_000_000 - 120,
        );
        $response->assertOk();
        Date::setTestNow();
    }

    public function test_build_v1_rejects_future_skew_beyond_30s(): void
    {
        Date::setTestNow(Date::createFromTimestamp(1_700_000_000));
        $response = $this->buildV1GetJson(
            '/api/v1/public/navigation',
            [],
            1_700_000_000 + 31,
        );
        $response->assertStatus(401);
        Date::setTestNow();
    }

    public function test_removing_key_id_invalidates_build_signature(): void
    {
        $timestamp = time();
        $path = '/api/v1/public/navigation';
        $bodyHash = hash('sha256', '');
        $stringToSign = implode('.', [
            (string) $timestamp,
            'build-v1',
            'GET',
            $path,
            '',
            $bodyHash,
        ]);
        $signature = hash_hmac('sha256', $stringToSign, self::BUILD);

        // Send build signature without the key id header — legacy path uses
        // runtime secret and different canonical form, so it must fail.
        $response = $this->withHeaders([
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
            'Accept' => 'application/json',
        ])->get('/api/v1/public/navigation');

        $response->assertStatus(401);
    }

    public function test_health_exposes_server_time_from_application_clock(): void
    {
        Date::setTestNow(Date::createFromTimestamp(1_700_000_123));
        $response = $this->getJson('/api/v1/health');
        $response->assertOk();
        $response->assertJsonPath('server_time', '2023-11-15T06:15:23+08:00');
        $response->assertJsonMissingPath('server_time_unix');
        Date::setTestNow();
    }

    public function test_health_maintenance_response_exposes_iso_server_time(): void
    {
        $originalSecret = config('app.api_shared_secret');
        Date::setTestNow(Date::createFromTimestamp(1_700_000_123));
        config(['app.api_shared_secret' => null]);

        try {
            $response = $this->getJson('/api/v1/health');
        } finally {
            Date::setTestNow();
            config(['app.api_shared_secret' => $originalSecret]);
        }

        $response->assertStatus(503);
        $response->assertJsonPath('status', 'maintenance');
        $response->assertJsonPath('server_time', '2023-11-15T06:15:23+08:00');
        $response->assertJsonMissingPath('server_time_unix');
    }

    public function test_production_fails_closed_when_build_secret_missing_even_if_runtime_valid(): void
    {
        // Valid 64-hex runtime, missing build — production must abort before auth.
        // app()->environment() reads the container env, not config('app.env').
        $this->app->detectEnvironment(static fn (): string => 'production');
        config([
            'app.api_shared_secret' => self::RUNTIME,
            'app.api_build_shared_secret' => null,
        ]);

        $response = $this->signedGetJson('/api/v1/public/navigation');
        $response->assertStatus(500);
    }

    public function test_production_fails_closed_when_credentials_are_identical(): void
    {
        $this->app->detectEnvironment(static fn (): string => 'production');
        config([
            'app.api_shared_secret' => self::RUNTIME,
            'app.api_build_shared_secret' => self::RUNTIME,
        ]);

        $response = $this->signedGetJson('/api/v1/public/navigation');
        $response->assertStatus(500);
    }

    public function test_production_fails_closed_when_runtime_secret_is_malformed(): void
    {
        $this->app->detectEnvironment(static fn (): string => 'production');
        config([
            'app.api_shared_secret' => 'not-64-hex',
            'app.api_build_shared_secret' => self::BUILD,
        ]);

        $response = $this->signedGetJson('/api/v1/public/navigation');
        $response->assertStatus(500);
    }

    public function test_rejects_decimal_timestamp(): void
    {
        $response = $this->withHeaders([
            'X-API-Timestamp' => '1700000000.5',
            'X-API-Signature' => 'deadbeef',
            'Accept' => 'application/json',
        ])->getJson('/api/v1/public/navigation');

        $response->assertStatus(401);
        $response->assertJsonFragment(['message' => 'Invalid timestamp format']);
    }

    public function test_rejects_exponent_timestamp(): void
    {
        $response = $this->withHeaders([
            'X-API-Timestamp' => '1e9',
            'X-API-Signature' => 'deadbeef',
            'Accept' => 'application/json',
        ])->getJson('/api/v1/public/navigation');

        $response->assertStatus(401);
        $response->assertJsonFragment(['message' => 'Invalid timestamp format']);
    }

    public function test_rejects_whitespace_timestamp(): void
    {
        $response = $this->withHeaders([
            'X-API-Timestamp' => ' 1700000000 ',
            'X-API-Signature' => 'deadbeef',
            'Accept' => 'application/json',
        ])->getJson('/api/v1/public/navigation');

        $response->assertStatus(401);
        $response->assertJsonFragment(['message' => 'Invalid timestamp format']);
    }

    public function test_build_v1_requires_64_hex_secret_outside_production(): void
    {
        config([
            'app.env' => 'local',
            'app.api_shared_secret' => self::RUNTIME,
            'app.api_build_shared_secret' => 'short-build-secret',
        ]);

        $timestamp = time();
        $path = '/api/v1/public/navigation';
        $bodyHash = hash('sha256', '');
        $stringToSign = implode('.', [
            (string) $timestamp,
            'build-v1',
            'GET',
            $path,
            '',
            $bodyHash,
        ]);
        $signature = hash_hmac('sha256', $stringToSign, 'short-build-secret');

        $response = $this->withHeaders([
            'X-API-Key-Id' => 'build-v1',
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
            'Accept' => 'application/json',
        ])->get('/api/v1/public/navigation');

        $response->assertStatus(500);
    }
}
