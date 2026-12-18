<?php

declare(strict_types=1);

namespace Tests\Feature\Middleware;

use App\Http\Middleware\EnsureApiHost;
use App\Http\Middleware\RequireCmsOrigin;
use App\Models\CaseStatistic;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use App\Models\User;
use App\Support\SippPushToken;
use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

/**
 * Ticket-004 Step 1 (RED): the CMS browser-session surface must answer only
 * requests that carry the exact CMS origin, and only on the nested admin API
 * host.
 *
 * Contract (design: "Origin, Cookie, and API Contract" + REQ-003):
 *   - `/api/v1/admin/*`, `/api/v1/auth/*` and `/sanctum/csrf-cookie` are
 *     stateful browser-session endpoints. They require an exact
 *     `Origin: https://admin.pn-tanahgrogot.go.id`. A missing or foreign
 *     origin is rejected before the controller runs: no session is created and
 *     no endpoint payload leaks.
 *   - The stateless personal-token import routes stay usable without a browser
 *     origin (the office-LAN runner has no session), but only on the admin API
 *     host.
 *   - The host decision is taken from the request Host, never from an
 *     untrusted `X-Forwarded-Host` header.
 *
 * These tests are expected to FAIL until Ticket-004 Step 2 lands the
 * `RequireCmsOrigin` / `EnsureApiHost` guards.
 */
class CmsOriginGuardTest extends TestCase
{
    use RefreshDatabase;

    private const ADMIN_API_HOST = 'admin-api.pn-tanahgrogot.go.id';

    private const PUBLIC_API_HOST = 'api.pn-tanahgrogot.go.id';

    /** The exact credentialed origin of the CMS SPA. */
    private const CMS_ORIGIN = 'https://admin.pn-tanahgrogot.go.id';

    /** The public website origin — never a valid CMS browser origin. */
    private const PUBLIC_ORIGIN = 'https://pn-tanahgrogot.go.id';

    private const ADMIN_NIP = '123456789012345678';

    private const ADMIN_PASSWORD = 'password123';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.url' => 'https://api.pn-tanahgrogot.go.id',
            'sipp_statistics.published_ids' => [34],
            'sipp_statistics.suppressed_ids' => [],
        ]);

        User::factory()->create([
            'nip' => self::ADMIN_NIP,
            'password' => bcrypt(self::ADMIN_PASSWORD),
            'role' => 'admin_it',
            'is_active' => true,
        ]);
    }

    // ── Contract anchors ──────────────────────────────────────────────

    public function test_cms_origin_is_the_configured_credentialed_origin(): void
    {
        $this->assertSame(self::CMS_ORIGIN, config('cors.cms_frontend_url'));
        $this->assertSame([self::CMS_ORIGIN], config('cors.allowed_origins'));
    }

    public function test_browser_guards_run_before_starting_a_session_or_authenticating(): void
    {
        $router = app('router');
        $routes = Route::getRoutes();
        $authRoute = $routes->match(Request::create('/api/v1/auth/user', 'GET'));
        $csrfRoute = $routes->match(Request::create('/sanctum/csrf-cookie', 'GET'));
        $livewireRoute = $routes->match(Request::create('/livewire/update', 'POST'));

        $authStack = $router->gatherRouteMiddleware($authRoute);
        $csrfStack = $router->gatherRouteMiddleware($csrfRoute);
        $livewireStack = $router->gatherRouteMiddleware($livewireRoute);

        $this->assertContains(RequireCmsOrigin::class, $authStack);
        $this->assertContains(RequireCmsOrigin::class, $csrfStack);
        $this->assertContains(StartSession::class, $authStack);
        $this->assertContains(StartSession::class, $csrfStack);
        $this->assertContains(EnsureApiHost::class.':cms', $authStack);
        $this->assertContains(EnsureApiHost::class, $livewireStack);
        $this->assertContains(StartSession::class, $livewireStack);

        $this->assertLessThan(
            array_search(StartSession::class, $authStack, true),
            array_search(RequireCmsOrigin::class, $authStack, true),
            'Origin validation must run before auth login starts a session.',
        );
        $this->assertLessThan(
            array_search(StartSession::class, $csrfStack, true),
            array_search(RequireCmsOrigin::class, $csrfStack, true),
            'Origin validation must run before Sanctum starts a CSRF session.',
        );
        $this->assertLessThan(
            array_search(Authenticate::class.':sanctum', $authStack, true),
            array_search(EnsureApiHost::class.':cms', $authStack, true),
            'Host validation must run before auth middleware.',
        );
        $this->assertLessThan(
            array_search(StartSession::class, $livewireStack, true),
            array_search(EnsureApiHost::class, $livewireStack, true),
            'Livewire host validation must run before starting a session.',
        );
    }

    public function test_livewire_update_and_upload_are_bound_to_the_cms_api_host(): void
    {
        $middleware = new EnsureApiHost;
        $next = static fn (Request $request): Response => new Response('handled', 204);

        foreach (['/livewire/update', '/livewire/upload-file'] as $path) {
            $adminRequest = Request::create('https://'.self::ADMIN_API_HOST.$path, 'POST');
            $this->assertSame(204, $middleware->handle($adminRequest, $next)->getStatusCode());

            try {
                $publicRequest = Request::create('https://'.self::PUBLIC_API_HOST.$path, 'POST');
                $middleware->handle($publicRequest, $next);
                $this->fail("Livewire path {$path} must be denied on the public API host.");
            } catch (HttpException $exception) {
                $this->assertSame(404, $exception->getStatusCode());
            }
        }
    }

    // ── CSRF bootstrap ────────────────────────────────────────────────

    public function test_csrf_cookie_endpoint_rejects_a_missing_origin(): void
    {
        $response = $this->withoutHeader('Origin')
            ->get('https://'.self::ADMIN_API_HOST.'/sanctum/csrf-cookie');

        $this->assertOriginDenied($response, 'sanctum/csrf-cookie without an Origin header');
    }

    public function test_json_csrf_token_endpoint_rejects_missing_and_public_origins(): void
    {
        $missing = $this->withoutHeader('Origin')
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/csrf-token');
        $this->assertOriginDenied($missing, 'api/v1/auth/csrf-token without an Origin header');

        $publicOrigin = $this->withHeader('Origin', self::PUBLIC_ORIGIN)
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/csrf-token');
        $this->assertOriginDenied($publicOrigin, 'api/v1/auth/csrf-token from the public origin');

        $foreignOrigin = $this->withHeader('Origin', 'https://evil.example.com')
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/csrf-token');
        $this->assertOriginDenied($foreignOrigin, 'api/v1/auth/csrf-token from a foreign origin');

        $this->withHeader('Origin', self::CMS_ORIGIN)
            ->getJson('https://'.self::PUBLIC_API_HOST.'/api/v1/auth/csrf-token')
            ->assertNotFound();
    }

    public function test_json_csrf_token_endpoint_accepts_the_exact_cms_origin(): void
    {
        $response = $this->withHeader('Origin', self::CMS_ORIGIN)
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/csrf-token');

        $response->assertOk()
            ->assertJsonStructure(['csrf_token']);
        $this->assertNotSame('', (string) $response->json('csrf_token'));
        $this->assertSame(
            self::CMS_ORIGIN,
            $response->headers->get('Access-Control-Allow-Origin'),
        );
    }

    public function test_csrf_cookie_endpoint_rejects_the_public_frontend_origin(): void
    {
        $response = $this->withHeader('Origin', self::PUBLIC_ORIGIN)
            ->get('https://'.self::ADMIN_API_HOST.'/sanctum/csrf-cookie');

        $this->assertOriginDenied($response, 'sanctum/csrf-cookie from the public origin');
    }

    public function test_csrf_cookie_endpoint_accepts_the_exact_cms_origin(): void
    {
        $response = $this->withHeader('Origin', self::CMS_ORIGIN)
            ->get('https://'.self::ADMIN_API_HOST.'/sanctum/csrf-cookie');

        $response->assertNoContent();
        $this->assertSame(
            self::CMS_ORIGIN,
            $response->headers->get('Access-Control-Allow-Origin'),
        );
        $this->assertNotNull(
            $this->cookie($response, 'XSRF-TOKEN'),
            'The CSRF bootstrap must still hand the browser an XSRF token.',
        );
    }

    // ── Auth endpoints ────────────────────────────────────────────────

    public function test_auth_login_rejects_a_missing_origin(): void
    {
        $response = $this->withoutHeader('Origin')
            ->postJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/login', $this->loginPayload());

        $this->assertOriginDenied($response, 'auth login without an Origin header');
    }

    public function test_auth_login_rejects_the_public_frontend_origin(): void
    {
        $response = $this->withHeader('Origin', self::PUBLIC_ORIGIN)
            ->postJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/login', $this->loginPayload());

        $this->assertOriginDenied($response, 'auth login from the public origin');
    }

    public function test_auth_login_rejects_a_foreign_origin(): void
    {
        $response = $this->withHeader('Origin', 'https://attacker.example.com')
            ->postJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/login', $this->loginPayload());

        $this->assertOriginDenied($response, 'auth login from a foreign origin');
    }

    public function test_auth_login_rejects_an_origin_that_merely_looks_like_the_cms_host(): void
    {
        $response = $this->withHeader('Origin', 'https://admin.pn-tanahgrogot.go.id.attacker.example.com')
            ->postJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/login', $this->loginPayload());

        $this->assertOriginDenied($response, 'auth login from a look-alike origin');
    }

    public function test_auth_login_accepts_the_exact_cms_origin(): void
    {
        $response = $this->withHeader('Origin', self::CMS_ORIGIN)
            ->postJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/login', $this->loginPayload());

        $response->assertOk()->assertJsonPath('message', 'Login berhasil.');
        $this->assertNotNull(
            $this->cookie($response, (string) config('session.cookie')),
            'A CMS-origin login must still establish the CMS session.',
        );
    }

    // ── Admin API with a live session ─────────────────────────────────

    public function test_admin_api_rejects_a_missing_origin_even_with_a_valid_session(): void
    {
        $session = $this->loginSessionCookie();

        $response = $this->withUnencryptedCookie((string) config('session.cookie'), $session)
            ->withoutHeader('Origin')
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/admin/dashboard/stats');

        $this->assertOriginDenied($response, 'admin API with a session and no Origin header');
    }

    public function test_admin_api_rejects_the_public_frontend_origin_even_with_a_valid_session(): void
    {
        $session = $this->loginSessionCookie();

        $response = $this->withUnencryptedCookie((string) config('session.cookie'), $session)
            ->withHeader('Origin', self::PUBLIC_ORIGIN)
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/admin/dashboard/stats');

        $this->assertOriginDenied($response, 'admin API with a session from the public origin');
    }

    public function test_admin_api_rejects_a_foreign_origin_even_with_a_valid_session(): void
    {
        $session = $this->loginSessionCookie();

        $response = $this->withUnencryptedCookie((string) config('session.cookie'), $session)
            ->withHeader('Origin', 'https://attacker.example.com')
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/admin/dashboard/stats');

        $this->assertOriginDenied($response, 'admin API with a session from a foreign origin');
    }

    public function test_admin_api_accepts_the_exact_cms_origin_with_a_valid_session(): void
    {
        $session = $this->loginSessionCookie();

        $response = $this->withUnencryptedCookie((string) config('session.cookie'), $session)
            ->withHeader('Origin', self::CMS_ORIGIN)
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/admin/dashboard/stats');

        $response->assertOk()->assertJsonStructure([
            'posts_count',
            'pages_count',
            'gallery_count',
            'applications_count',
        ]);
    }

    // ── Stateless personal-token imports ──────────────────────────────

    public function test_personal_token_import_routes_work_without_a_browser_origin(): void
    {
        $token = $this->adminToken();

        $sipp = $this->withoutHeader('Origin')
            ->withHeader('Authorization', 'Bearer '.$token)
            ->postJson(
                'https://'.self::ADMIN_API_HOST.'/api/v1/admin/sipp-schedules/import',
                $this->sippPayload(),
            );

        $sipp->assertOk()->assertJsonPath('status', 'success');

        $statistics = $this->withoutHeader('Origin')
            ->withHeader('Authorization', 'Bearer '.$token)
            ->postJson(
                'https://'.self::ADMIN_API_HOST.'/api/v1/admin/case-statistics/import',
                $this->caseStatisticsPayload(),
            );

        $statistics->assertOk()->assertJsonPath('status', 'success');
    }

    public function test_personal_token_import_routes_are_rejected_on_the_public_api_host(): void
    {
        $token = $this->adminToken();
        $before = [
            SippSchedule::query()->count(),
            CaseStatistic::query()->count(),
            IntegrationRun::query()->count(),
        ];

        $response = $this->withoutHeader('Origin')
            ->withHeader('Authorization', 'Bearer '.$token)
            ->postJson(
                'https://'.self::PUBLIC_API_HOST.'/api/v1/admin/sipp-schedules/import',
                $this->sippPayload(),
            );

        $this->assertHostDenied($response, 'SIPP push import on the public API host');
        $this->assertSame($before, [
            SippSchedule::query()->count(),
            CaseStatistic::query()->count(),
            IntegrationRun::query()->count(),
        ], 'A wrong-host token import must not mutate data or create an integration run.');
    }

    public function test_trusted_proxy_forwarded_host_cannot_authorize_a_wrong_host(): void
    {
        $previousProxies = Request::getTrustedProxies();
        $previousHeaderSet = Request::getTrustedHeaderSet();
        config(['trustedproxy.proxies' => ['127.0.0.1']]);

        try {
            $response = $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])
                ->withHeaders([
                    'X-Forwarded-Host' => self::ADMIN_API_HOST,
                    'X-Forwarded-Proto' => 'https',
                    'Origin' => self::CMS_ORIGIN,
                ])
                ->getJson('https://'.self::PUBLIC_API_HOST.'/api/v1/admin/posts');

            $this->assertHostDenied($response, 'CMS API with a trusted proxy and forged forwarded host');
        } finally {
            Request::setTrustedProxies($previousProxies, $previousHeaderSet);
        }
    }

    // ── Forwarded-host trust ──────────────────────────────────────────

    public function test_untrusted_forwarded_host_cannot_authorize_the_admin_api_host(): void
    {
        $response = $this->withHeaders([
            'X-Forwarded-Host' => self::ADMIN_API_HOST,
            'X-Forwarded-Proto' => 'https',
        ])->getJson('https://'.self::PUBLIC_API_HOST.'/api/v1/admin/posts');

        $this->assertHostDenied($response, 'admin API on the public host with a forwarded admin host');
    }

    public function test_untrusted_forwarded_host_cannot_deny_the_admin_api_host(): void
    {
        $response = $this->withHeaders([
            'X-Forwarded-Host' => self::PUBLIC_API_HOST,
            'X-Forwarded-Proto' => 'https',
        ])->withHeader('Origin', self::CMS_ORIGIN)
            ->getJson('https://'.self::ADMIN_API_HOST.'/api/v1/admin/posts');

        $response->assertUnauthorized();
    }

    // ── Helpers ───────────────────────────────────────────────────────

    /**
     * A denial must be a client error that proves the controller never ran:
     * 401 (auth challenge) and 422 (validation result) are the responses the
     * endpoint itself produces, so they cannot stand in for a rejection.
     */
    private function assertOriginDenied(TestResponse $response, string $context): void
    {
        $status = $response->getStatusCode();

        $this->assertGreaterThanOrEqual(400, $status, $context.': expected a client error, got '.$status);
        $this->assertLessThan(500, $status, $context.': expected a client error, got '.$status);
        $this->assertNotContains(
            $status,
            [401, 422],
            $context.': the request reached the controller (status '.$status.') instead of being rejected.',
        );
        $this->assertNull(
            $this->cookie($response, (string) config('session.cookie')),
            $context.': a rejected request must not start or refresh a CMS session.',
        );
    }

    /**
     * A host-boundary denial: the route must not be served on this host. A
     * redirect is only acceptable when it points at the admin API host.
     */
    private function assertHostDenied(TestResponse $response, string $context): void
    {
        $status = $response->getStatusCode();

        if (in_array($status, [301, 302, 303, 307, 308], true)) {
            $location = (string) $response->headers->get('Location');

            $this->assertStringContainsString(
                self::ADMIN_API_HOST,
                $location,
                $context.': expected a denial or a redirect to the admin API host, got a redirect to "'.$location.'".',
            );

            return;
        }

        $this->assertContains(
            $status,
            [400, 403, 404],
            $context.': expected the host boundary to deny the route (400/403/404), got '.$status
                .' — body: '.$this->bodySnippet($response),
        );
    }

    /**
     * One-line response excerpt for failure messages.
     */
    private function bodySnippet(TestResponse $response): string
    {
        $body = (string) $response->getContent();

        return substr(trim((string) preg_replace('/\s+/', ' ', $body)), 0, 120);
    }

    private function cookie(TestResponse $response, string $name): ?Cookie
    {
        return collect($response->headers->getCookies())
            ->first(fn (Cookie $cookie): bool => $cookie->getName() === $name);
    }

    /**
     * Log in through the CMS origin and return the raw (encrypted) session
     * cookie value so the next request carries a real browser session.
     */
    private function loginSessionCookie(): string
    {
        $response = $this->withHeader('Origin', self::CMS_ORIGIN)
            ->postJson('https://'.self::ADMIN_API_HOST.'/api/v1/auth/login', $this->loginPayload());

        $response->assertOk();

        $cookie = $this->cookie($response, (string) config('session.cookie'));

        $this->assertNotNull(
            $cookie,
            'Expected the CMS login to issue a session cookie; headers: '
                .json_encode($response->headers->all()),
        );

        return (string) $cookie->getValue();
    }

    private function adminToken(): string
    {
        return User::query()->where('nip', self::ADMIN_NIP)->firstOrFail()
            ->createToken('office-sync', SippPushToken::abilities())->plainTextToken;
    }

    /**
     * @return array{nip: string, password: string}
     */
    private function loginPayload(): array
    {
        return [
            'nip' => self::ADMIN_NIP,
            'password' => self::ADMIN_PASSWORD,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function sippPayload(): array
    {
        return [
            'operation' => 'rolling_window',
            'dates' => ['2026-10-15'],
            'rows' => [[
                'external_id' => 'origin-guard-row-1',
                'hearing_date' => '2026-10-15',
                'hearing_time' => '09:00',
                'case_number' => '11/Pdt/2026/PN.Tgt',
                'agenda' => 'Sidang Pertama',
                'courtroom' => 'Ruang 1',
                'parties_summary' => 'Pihak: A',
                'source_url' => 'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang',
            ]],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function caseStatisticsPayload(): array
    {
        return [
            'snapshot' => 'sipp-statistics-snapshot/v1',
            'period' => '2026-10',
            'total_sisa' => 5,
            'rows' => [[
                'case_type' => 'perdata',
                'classification' => 'Gugatan',
                'sipp_classification_id' => 34,
                'sisa_bulan_lalu' => 3,
                'perkara_masuk' => 4,
                'putus' => 2,
                'minutasi' => 2,
                'belum_minutasi' => 1,
                'sisa' => 5,
            ]],
        ];
    }
}
