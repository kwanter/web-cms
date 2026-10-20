<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\HttpFoundation\Cookie;
use Tests\TestCase;

class AuthOriginCookieScopeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        User::factory()->create([
            'nip' => '123456789012345678',
            'password' => bcrypt('password123'),
            'role' => 'staff_humas',
        ]);
    }

    public function test_default_session_cookie_name_is_admin_specific(): void
    {
        $this->assertSame('web-cms-admin-session', config('session.cookie'));
    }

    public function test_session_cookie_domain_is_limited_to_the_admin_host_family(): void
    {
        $this->assertSame('.admin.pn-tanahgrogot.go.id', config('session.domain'));
    }

    public function test_sanctum_stateful_host_configuration_excludes_public_hosts(): void
    {
        $stateful = config('sanctum.stateful');

        $this->assertContains('admin.pn-tanahgrogot.go.id', $stateful);
        $this->assertContains('api.admin.pn-tanahgrogot.go.id', $stateful);
        $this->assertNotContains('pn-tanahgrogot.go.id', $stateful);
        $this->assertNotContains('api.pn-tanahgrogot.go.id', $stateful);
    }

    public function test_login_issues_session_cookie_with_admin_domain(): void
    {
        $this->withoutMiddleware(ValidateCsrfToken::class);

        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '123456789012345678',
            'password' => 'password123',
        ]);

        $response->assertOk();
        $sessionCookie = collect($response->headers->getCookies())
            ->first(fn (Cookie $cookie): bool => $cookie->getName() === 'web-cms-admin-session');

        $this->assertNotNull(
            $sessionCookie,
            'Expected the login response to set the CMS session cookie; headers: '
                .json_encode($response->headers->all()),
        );
        $this->assertSame('.admin.pn-tanahgrogot.go.id', $sessionCookie->getDomain());
        $this->assertNotContains(
            'web-cms-session',
            array_map(
                static fn (Cookie $cookie): string => $cookie->getName(),
                $response->headers->getCookies(),
            ),
        );
    }

    public function test_csrf_cookie_bootstrap_allows_the_cms_frontend_origin(): void
    {
        $this->assertSame(
            ['https://admin.pn-tanahgrogot.go.id'],
            config('cors.allowed_origins'),
        );
        $this->assertTrue(config('cors.supports_credentials'));

        $response = $this->withHeaders([
            'Origin' => 'https://admin.pn-tanahgrogot.go.id',
            'Referer' => 'https://admin.pn-tanahgrogot.go.id/cms/login',
        ])->get('/sanctum/csrf-cookie');

        $response->assertNoContent();
        $this->assertSame(
            'https://admin.pn-tanahgrogot.go.id',
            $response->headers->get('Access-Control-Allow-Origin'),
        );
        $this->assertSame('true', $response->headers->get('Access-Control-Allow-Credentials'));

        $csrfCookie = collect($response->headers->getCookies())
            ->first(fn (Cookie $cookie): bool => $cookie->getName() === 'XSRF-TOKEN');
        $this->assertNotNull($csrfCookie);
        $this->assertSame('.admin.pn-tanahgrogot.go.id', $csrfCookie->getDomain());
        $this->assertFalse($csrfCookie->isHttpOnly());
    }

    public function test_public_frontend_is_not_in_the_credentialed_cors_allowlist(): void
    {
        $this->assertNotContains(
            'https://pn-tanahgrogot.go.id',
            config('cors.allowed_origins'),
        );
        $this->assertSame([], config('cors.allowed_origins_patterns'));
    }
}
