<?php

declare(strict_types=1);

namespace Tests\Unit\Support;

use App\Support\AuthOriginConfig;
use Tests\TestCase;

class AuthOriginConfigTest extends TestCase
{
    private const PUBLIC_FRONTEND = 'https://pn-tanahgrogot.go.id';

    private const CMS_FRONTEND = 'https://admin.pn-tanahgrogot.go.id';

    /**
     * @param  array<int, string>|null  $statefulDomains
     */
    private function configureAuthOrigins(
        ?string $cmsFrontend = self::CMS_FRONTEND,
        ?string $sessionDomain = null,
        ?array $statefulDomains = ['admin.pn-tanahgrogot.go.id', 'admin-api.pn-tanahgrogot.go.id'],
        ?string $cmsApiUrl = 'https://admin-api.pn-tanahgrogot.go.id',
    ): void {
        config([
            'app.url' => 'https://api.pn-tanahgrogot.go.id',
            'cors.frontend_url' => self::PUBLIC_FRONTEND,
            'cors.cms_frontend_url' => $cmsFrontend,
            'sanctum.stateful' => $statefulDomains,
            'session.domain' => $sessionDomain,
            'services.cms_api_url' => $cmsApiUrl,
        ]);
    }

    public function test_public_frontend_identity_remains_separate_from_cms_auth_origin(): void
    {
        $this->configureAuthOrigins();

        $this->assertSame(self::PUBLIC_FRONTEND, AuthOriginConfig::frontendUrl());
        $this->assertSame(self::CMS_FRONTEND, AuthOriginConfig::cmsFrontendUrl());
        $this->assertSame(['https://admin.pn-tanahgrogot.go.id'], AuthOriginConfig::allowedOrigins());
    }

    public function test_aligned_cms_origin_cookie_and_stateful_domain_contract_is_valid(): void
    {
        $this->configureAuthOrigins();

        $this->assertSame([], AuthOriginConfig::validate(requireHttps: true));
        $this->assertSame('admin.pn-tanahgrogot.go.id', AuthOriginConfig::cmsFrontendHost());
    }

    public function test_cookie_scope_uses_hostname_while_stateful_origins_retain_https_ports(): void
    {
        $this->configureAuthOrigins(
            cmsFrontend: 'https://admin.pn-tanahgrogot.go.id:8443',
            statefulDomains: ['admin.pn-tanahgrogot.go.id:8443', 'admin-api.pn-tanahgrogot.go.id:9443'],
            cmsApiUrl: 'https://admin-api.pn-tanahgrogot.go.id:9443',
        );
        config(['cors.frontend_url' => 'https://pn-tanahgrogot.go.id:8443']);

        $this->assertSame([], AuthOriginConfig::validate(requireHttps: true));
        $this->assertSame('admin.pn-tanahgrogot.go.id:8443', AuthOriginConfig::cmsFrontendHost());
        $this->assertSame('admin-api.pn-tanahgrogot.go.id:9443', AuthOriginConfig::cmsApiHostWithPort());
        $this->assertSame('admin-api.pn-tanahgrogot.go.id', AuthOriginConfig::cmsApiHost());

        config(['session.domain' => '.pn-tanahgrogot.go.id']);
        $this->assertStringContainsString(
            'must not cover the public FRONTEND_URL host',
            implode(' ', AuthOriginConfig::validate(requireHttps: true)),
        );

        config([
            'session.domain' => null,
            'sanctum.stateful' => ['admin.pn-tanahgrogot.go.id', 'admin-api.pn-tanahgrogot.go.id'],
        ]);
        $this->assertStringContainsString(
            'SANCTUM_STATEFUL_DOMAINS must include',
            implode(' ', AuthOriginConfig::validate(requireHttps: true)),
        );
    }

    public function test_explicit_cms_api_origin_is_normalized_without_using_public_app_url(): void
    {
        $this->configureAuthOrigins();
        config(['services.cms_api_url' => 'https://ADMIN-API.PN-TANAHGROGOT.GO.ID:8443/']);

        $this->assertSame('https://admin-api.pn-tanahgrogot.go.id:8443', AuthOriginConfig::cmsApiUrl());
    }

    public function test_loopback_cms_api_origin_is_available_for_local_development(): void
    {
        config(['services.cms_api_url' => 'http://localhost:8000/']);

        $this->assertSame('http://localhost:8000', AuthOriginConfig::cmsApiUrl());
    }

    public function test_loopback_cms_api_origin_is_rejected_in_production(): void
    {
        $this->app->instance('env', 'production');
        $this->configureAuthOrigins();
        config(['services.cms_api_url' => 'http://localhost:8000']);

        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('CMS_API_URL');

        AuthOriginConfig::cmsApiUrl();
    }

    public function test_public_and_cms_api_hosts_derive_from_their_configured_origins(): void
    {
        $this->configureAuthOrigins();

        $this->assertSame('api.pn-tanahgrogot.go.id', AuthOriginConfig::publicApiHost());
        $this->assertSame('admin-api.pn-tanahgrogot.go.id', AuthOriginConfig::cmsApiHost());
    }

    public function test_local_cms_api_host_uses_the_local_backend_host(): void
    {
        $this->configureAuthOrigins(cmsFrontend: 'http://localhost:3000');
        config(['app.url' => 'http://localhost:8000']);

        $this->assertSame('localhost', AuthOriginConfig::publicApiHost());
        $this->assertSame('localhost', AuthOriginConfig::cmsApiHost());
    }

    public function test_api_host_derivation_normalizes_canonical_origin_hosts(): void
    {
        $this->configureAuthOrigins(
            cmsFrontend: 'https://ADMIN.PN-TANAHGROGOT.GO.ID',
            cmsApiUrl: 'https://ADMIN-API.PN-TANAHGROGOT.GO.ID',
        );
        config(['app.url' => 'https://API.PN-TANAHGROGOT.GO.ID']);

        $this->assertSame('api.pn-tanahgrogot.go.id', AuthOriginConfig::publicApiHost());
        $this->assertSame('admin-api.pn-tanahgrogot.go.id', AuthOriginConfig::cmsApiHost());
    }

    public function test_local_cms_api_host_uses_the_local_backend_host_when_frontend_uses_localhost(): void
    {
        $this->configureAuthOrigins(cmsFrontend: 'http://localhost:3000');
        config(['app.url' => 'http://127.0.0.1:8000']);

        $this->assertSame('127.0.0.1', AuthOriginConfig::cmsApiHost());
    }

    public function test_missing_cms_frontend_url_fails_even_when_public_frontend_is_configured(): void
    {
        $this->configureAuthOrigins(cmsFrontend: null);

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertNotSame([], $errors);
        $this->assertStringContainsString('CMS_FRONTEND_URL', implode(' ', $errors));
        $this->assertSame([], AuthOriginConfig::allowedOrigins());
    }

    public function test_production_cms_frontend_url_requires_https(): void
    {
        $this->configureAuthOrigins(cmsFrontend: 'http://admin.pn-tanahgrogot.go.id');

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('CMS_FRONTEND_URL', implode(' ', $errors));
        $this->assertStringContainsString('https', implode(' ', $errors));
    }

    public function test_cms_frontend_url_must_be_an_exact_origin(): void
    {
        $this->configureAuthOrigins(cmsFrontend: 'https://admin.pn-tanahgrogot.go.id/cms?from=public');

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('CMS_FRONTEND_URL', implode(' ', $errors));
        $this->assertStringContainsString('exact origin', implode(' ', $errors));
    }

    public function test_cms_frontend_host_must_be_in_sanctum_stateful_domains(): void
    {
        $this->configureAuthOrigins(
            statefulDomains: ['pn-tanahgrogot.go.id', 'api.pn-tanahgrogot.go.id'],
        );

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('SANCTUM_STATEFUL_DOMAINS', implode(' ', $errors));
        $this->assertStringContainsString('admin.pn-tanahgrogot.go.id', implode(' ', $errors));
    }

    public function test_public_frontend_and_api_hosts_must_not_be_stateful(): void
    {
        $this->configureAuthOrigins(
            statefulDomains: [
                'admin.pn-tanahgrogot.go.id',
                'admin-api.pn-tanahgrogot.go.id',
                'pn-tanahgrogot.go.id:443',
                'api.pn-tanahgrogot.go.id:443',
            ],
        );

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('public', strtolower(implode(' ', $errors)));
        $this->assertStringContainsString('api.pn-tanahgrogot.go.id', implode(' ', $errors));
    }

    public function test_legacy_session_cookie_name_is_rejected(): void
    {
        $this->configureAuthOrigins();
        config(['session.cookie' => 'web-cms-session']);

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('SESSION_COOKIE', implode(' ', $errors));
        $this->assertStringContainsString('legacy', strtolower(implode(' ', $errors)));
    }

    public function test_noncanonical_session_cookie_name_is_rejected(): void
    {
        $this->configureAuthOrigins();
        config(['session.cookie' => 'custom-cms-session']);

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('SESSION_COOKIE', implode(' ', $errors));
        $this->assertStringContainsString('web-cms-admin-session', implode(' ', $errors));
    }

    public function test_session_domain_must_not_cover_the_public_frontend(): void
    {
        $this->configureAuthOrigins(sessionDomain: '.pn-tanahgrogot.go.id');

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('SESSION_DOMAIN', implode(' ', $errors));
        $this->assertStringContainsString('public', strtolower(implode(' ', $errors)));
    }

    public function test_nested_admin_session_domain_is_rejected_for_single_level_cms_api(): void
    {
        $this->configureAuthOrigins(sessionDomain: '.admin.pn-tanahgrogot.go.id');

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('SESSION_DOMAIN', implode(' ', $errors));
        $this->assertStringContainsString('admin-api.pn-tanahgrogot.go.id', implode(' ', $errors));
    }

    public function test_empty_session_domain_is_valid_for_host_only_cookies(): void
    {
        $this->configureAuthOrigins(sessionDomain: '');

        $this->assertSame([], AuthOriginConfig::validate(requireHttps: true));
    }

    public function test_cms_api_host_must_be_in_sanctum_stateful_domains(): void
    {
        $this->configureAuthOrigins(statefulDomains: ['admin.pn-tanahgrogot.go.id']);

        $errors = AuthOriginConfig::validate(requireHttps: true);

        $this->assertStringContainsString('SANCTUM_STATEFUL_DOMAINS', implode(' ', $errors));
        $this->assertStringContainsString('admin-api.pn-tanahgrogot.go.id', implode(' ', $errors));
    }

    public function test_cms_api_url_rejects_unrelated_or_colliding_domains(): void
    {
        foreach ([
            'https://evil.example.com',
            'https://api.pn-tanahgrogot.go.id',
            'https://admin.pn-tanahgrogot.go.id',
            'https://pn-tanahgrogot.go.id',
        ] as $invalidUrl) {
            $this->configureAuthOrigins(cmsApiUrl: $invalidUrl);

            $errors = AuthOriginConfig::validate(requireHttps: true);
            $this->assertNotSame([], $errors, "Expected {$invalidUrl} to fail AuthOriginConfig validation.");
        }
    }
}
