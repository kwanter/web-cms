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

    public function test_session_cookie_domain_is_host_only(): void
    {
        $this->assertNull(config('session.domain'));
    }

    public function test_sanctum_stateful_host_configuration_excludes_public_hosts(): void
    {
        $stateful = config('sanctum.stateful');

        $this->assertContains('admin.pn-tanahgrogot.go.id', $stateful);
        $this->assertContains('admin-api.pn-tanahgrogot.go.id', $stateful);
        $this->assertNotContains('pn-tanahgrogot.go.id', $stateful);
        $this->assertNotContains('api.pn-tanahgrogot.go.id', $stateful);
    }

    public function test_login_issues_host_only_session_cookie(): void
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
        $this->assertNull($sessionCookie->getDomain());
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
        $this->assertContains('X-CSRF-TOKEN', config('cors.allowed_headers'));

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
        $this->assertNull($csrfCookie->getDomain());
        $this->assertFalse($csrfCookie->isHttpOnly());
    }

    public function test_json_csrf_token_endpoint_returns_token_and_authorizes_mutations(): void
    {
        $response = $this->withHeaders([
            'Origin' => 'https://admin.pn-tanahgrogot.go.id',
            'Referer' => 'https://admin.pn-tanahgrogot.go.id/cms/login',
        ])->getJson('https://admin-api.pn-tanahgrogot.go.id/api/v1/auth/csrf-token');

        $response->assertOk()
            ->assertJsonStructure(['csrf_token']);

        $token = (string) $response->json('csrf_token');
        $this->assertNotSame('', $token);

        $cacheControl = strtolower((string) $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('no-store', $cacheControl);
        $this->assertStringContainsString('private', $cacheControl);
        $this->assertSame('no-store', $response->headers->get('Cloudflare-CDN-Cache-Control'));
        $this->assertSame('https://admin.pn-tanahgrogot.go.id', $response->headers->get('Access-Control-Allow-Origin'));
        $this->assertSame('true', $response->headers->get('Access-Control-Allow-Credentials'));

        foreach ($response->headers->getCookies() as $cookie) {
            $this->assertNull($cookie->getDomain(), "Cookie {$cookie->getName()} must stay host-only.");
        }

        // Verify real CSRF enforcement with X-CSRF-TOKEN in non-console mode.
        $previousEnv = $this->app['env'];
        $consoleMode = new \ReflectionProperty($this->app, 'isRunningInConsole');
        $previousConsoleMode = $consoleMode->getValue($this->app);

        try {
            $this->app['env'] = 'production';
            $consoleMode->setValue($this->app, false);

            $this->withHeaders([
                'Origin' => 'https://admin.pn-tanahgrogot.go.id',
                'Referer' => 'https://admin.pn-tanahgrogot.go.id/cms/login',
                'X-CSRF-TOKEN' => 'invalid-csrf-token',
            ])->postJson('https://admin-api.pn-tanahgrogot.go.id/api/v1/auth/login', [
                'nip' => '123456789012345678',
                'password' => 'password123',
            ])->assertStatus(419);

            $loginResponse = $this->withHeaders([
                'Origin' => 'https://admin.pn-tanahgrogot.go.id',
                'Referer' => 'https://admin.pn-tanahgrogot.go.id/cms/login',
                'X-CSRF-TOKEN' => $token,
            ])->postJson('https://admin-api.pn-tanahgrogot.go.id/api/v1/auth/login', [
                'nip' => '123456789012345678',
                'password' => 'password123',
            ]);

            $loginResponse->assertOk();
            $sessionCookie = collect($loginResponse->headers->getCookies())
                ->first(fn (Cookie $cookie): bool => $cookie->getName() === 'web-cms-admin-session');
            $this->assertNotNull($sessionCookie);
            $this->assertNull($sessionCookie->getDomain());
        } finally {
            $this->app['env'] = $previousEnv;
            $consoleMode->setValue($this->app, $previousConsoleMode);
        }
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
