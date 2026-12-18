<?php

declare(strict_types=1);

namespace Tests\Feature\Middleware;

use App\Http\Middleware\EnsureApiHost;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as RouteFacade;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

/**
 * Pins every route in routes/api.php to its authorization tier. The admin
 * group repeats admin.role tiers per route line (20+ repetitions), so a
 * forgotten tier or a group refactor that silently widens access must fail
 * here before it ships. Update rows in lockstep with routes/api.php — a
 * failing row means the route matrix changed, not that the test is stale.
 *
 * The same file also carries the host-boundary matrix (Ticket-004): the CMS
 * browser-session surface is served by the nested admin API host only, while
 * the public API host keeps the public signed reads.
 */
class RouteMiddlewareMatrixTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    protected function setUp(): void
    {
        parent::setUp();

        config(['app.url' => 'https://api.pn-tanahgrogot.go.id']);
    }

    /**
     * Admin routes that must stay stateless. The office-LAN `sipp:push` runner
     * authenticates with a Sanctum personal access token and has no session, so
     * the session/CSRF half of the admin base is unsatisfiable there —
     * production answered 419 for a valid token. These routes must still carry
     * the auth and role tiers, and must never gain a session.
     *
     * @var list<string>
     */
    private const STATELESS_ADMIN_ROUTES = [
        'api/v1/admin/sipp-schedules/import',
        'api/v1/admin/case-statistics/import',
        'api/v1/admin/case-statistics/import-capabilities',
    ];

    /** The public API host: signed public reads and media only. */
    private const PUBLIC_API_HOST = 'api.pn-tanahgrogot.go.id';

    /** The nested admin API host: the whole CMS browser-session surface. */
    private const ADMIN_API_HOST = 'admin-api.pn-tanahgrogot.go.id';

    /** The credentialed CMS SPA origin (the only valid browser origin). */
    private const CMS_ORIGIN = 'https://admin.pn-tanahgrogot.go.id';

    /**
     * The CMS surface that must be reachable only on the admin API host.
     *
     * Columns: label, method, path, expects a JSON response, status expected
     * on the admin API host.
     *
     * @var list<array{0: string, 1: string, 2: string, 3: bool, 4: int}>
     */
    private const HOST_BOUNDARY_SURFACE = [
        ['json csrf token', 'GET', '/api/v1/auth/csrf-token', true, 200],
        ['auth api', 'GET', '/api/v1/auth/user', true, 401],
        ['admin api', 'GET', '/api/v1/admin/posts', true, 401],
        ['sanctum csrf cookie', 'GET', '/sanctum/csrf-cookie', false, 204],
        ['filament panel', 'GET', '/admin/login', false, 200],
        ['updater cutover', 'POST', '/admin/cutover/issue', false, 302],
    ];

    public function test_every_route_matches_its_pinned_tier(): void
    {
        foreach ($this->rows() as [$method, $uri, $required, $forbidden]) {
            $middleware = $this->route($method, $uri)->gatherMiddleware();

            foreach ($required as $token) {
                $this->assertContains(
                    $token,
                    $middleware,
                    "{$method} {$uri} is missing middleware [{$token}].",
                );
            }

            foreach ($forbidden as $token) {
                $this->assertNotContains(
                    $token,
                    $middleware,
                    "{$method} {$uri} must not carry middleware [{$token}].",
                );
            }
        }
    }

    public function test_admin_prefix_always_carries_the_full_auth_base(): void
    {
        foreach (RouteFacade::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/v1/admin')) {
                continue;
            }

            $middleware = $route->gatherMiddleware();

            if (in_array($route->uri(), self::STATELESS_ADMIN_ROUTES, true)) {
                foreach ([EnsureApiHost::class.':cms', 'auth:sanctum', 'sipp.push.ability', 'admin.role:admin_it', 'throttle:api'] as $token) {
                    $this->assertContains($token, $middleware, $route->uri()." lost [{$token}].");
                }

                $this->assertNotContains(
                    'web',
                    $middleware,
                    $route->uri().' must stay stateless: a token-only client cannot satisfy CSRF.',
                );

                $this->assertNotContains(
                    'session.only',
                    $middleware,
                    $route->uri().' must accept the office-LAN push token.',
                );

                $this->assertNotContains(
                    'api.signature',
                    $middleware,
                    $route->uri().' must not use the public read signature.',
                );

                continue;
            }

            foreach ([EnsureApiHost::class.':cms', 'web', 'auth:sanctum', 'session.only', 'admin.role', 'admin.staff-area', 'throttle:api'] as $token) {
                $this->assertContains($token, $middleware, $route->uri()." lost [{$token}].");
            }

            $this->assertNotContains(
                'api.signature',
                $middleware,
                $route->uri().' must not use the public read signature.',
            );
        }
    }

    public function test_public_prefix_always_requires_the_request_signature(): void
    {
        foreach (RouteFacade::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/v1/public')) {
                continue;
            }

            $this->assertContains(
                EnsureApiHost::class.':public',
                $route->gatherMiddleware(),
                $route->uri().' lost the public API host guard.',
            );

            $this->assertContains(
                'api.signature',
                $route->gatherMiddleware(),
                $route->uri().' lost the [api.signature] guard.',
            );
        }
    }

    /**
     * The public API host serves public signed reads — it must never answer
     * the CMS browser-session surface, not even with a legitimate CMS Origin.
     * The Origin is valid, so only the host boundary can reject these.
     *
     * Every row is probed and the failures are collected, so one run reports
     * the whole gap instead of only the first offending row.
     */
    public function test_admin_surface_is_denied_on_the_public_api_host(): void
    {
        $failures = [];

        foreach (self::HOST_BOUNDARY_SURFACE as [$label, $method, $path, $json]) {
            $response = $this->hostRequest($method, $path, self::PUBLIC_API_HOST, $json, [
                'Origin' => self::CMS_ORIGIN,
            ]);

            $status = $response->getStatusCode();

            if (in_array($status, [301, 302, 303, 307, 308], true)) {
                $location = (string) $response->headers->get('Location');

                if (! str_contains($location, self::ADMIN_API_HOST)) {
                    $failures[] = "{$label} on {$path}: redirected to \"{$location}\" instead of the admin API host";
                }

                continue;
            }

            if (! in_array($status, [400, 403, 404], true)) {
                $failures[] = "{$label} on {$path}: expected a host-boundary denial (400/403/404), got {$status}"
                    .' — body: '.$this->bodySnippet($response);
            }
        }

        $this->assertSame(
            [],
            $failures,
            'The public API host must deny the whole CMS surface:'.PHP_EOL.implode(PHP_EOL, $failures),
        );
    }

    /**
     * The admin API host serves the CMS surface. The expected statuses are the
     * endpoints' own answers (401 unauthenticated, 204 CSRF bootstrap, 200
     * Filament login, 302 Filament auth redirect) — proof that the request
     * reached the route instead of being stopped by a host guard.
     */
    public function test_admin_surface_is_served_on_the_admin_api_host(): void
    {
        $failures = [];

        foreach (self::HOST_BOUNDARY_SURFACE as [$label, $method, $path, $json, $expected]) {
            $response = $this->hostRequest(
                $method,
                $path,
                self::ADMIN_API_HOST,
                $json,
                $this->originHeadersFor($path),
            );

            $status = $response->getStatusCode();

            if ($status !== $expected) {
                $failures[] = "{$label} on {$path}: expected {$expected}, got {$status}"
                    .' — body: '.$this->bodySnippet($response);

                continue;
            }

            if ($expected === 302) {
                $location = (string) $response->headers->get('Location');

                if (! str_contains($location, self::ADMIN_API_HOST)) {
                    $failures[] = "{$label} on {$path}: redirected to \"{$location}\" instead of the admin API host";
                }
            }
        }

        $this->assertSame(
            [],
            $failures,
            'The admin API host must serve the whole CMS surface:'.PHP_EOL.implode(PHP_EOL, $failures),
        );
    }

    /**
     * The public signed-read surface must stay available on the public API
     * host — the host guard may not narrow the public API.
     */
    public function test_public_signed_reads_remain_available_on_the_public_api_host(): void
    {
        $this->signedGetJson('https://'.self::PUBLIC_API_HOST.'/api/v1/public/navigation')
            ->assertOk();
    }

    public function test_public_api_and_web_surface_are_denied_on_the_admin_api_host(): void
    {
        foreach (
            [
                ['public home', 'GET', '/', false],
                ['public health API', 'GET', '/api/v1/health', true],
                ['public signed read API', 'GET', '/api/v1/public/navigation', true],
            ] as [$label, $method, $path, $json]
        ) {
            $response = $this->hostRequest($method, $path, self::ADMIN_API_HOST, $json);

            $this->assertSame(
                404,
                $response->getStatusCode(),
                "{$label} must be denied on the admin API host; got {$response->getStatusCode()}.",
            );
        }

        $this->get('https://'.self::PUBLIC_API_HOST.'/')
            ->assertOk();
    }

    public function test_public_storage_and_auth_redirect_routes_are_pinned_to_their_hosts(): void
    {
        $routes = RouteFacade::getRoutes();
        $expectedMiddleware = [
            ['GET', 'storage/{path}', EnsureApiHost::class.':public'],
            ['GET', 'login', EnsureApiHost::class.':cms'],
        ];

        foreach ($expectedMiddleware as [$method, $uri, $middleware]) {
            $route = null;

            foreach ($routes as $candidate) {
                if ($candidate->uri() === $uri && in_array($method, $candidate->methods(), true)) {
                    $route = $candidate;
                    break;
                }
            }

            $this->assertNotNull($route, "Expected web route {$method} {$uri} to exist.");
            $this->assertContains($middleware, $route->gatherMiddleware(), "{$method} {$uri} lost its host guard.");
        }
    }

    /**
     * @return list<array{0: string, 1: string, 2: list<string>, 3: list<string>}>
     */
    private function rows(): array
    {
        $cmsHost = EnsureApiHost::class.':cms';
        $publicHost = EnsureApiHost::class.':public';
        $adminBase = [$cmsHost, 'web', 'auth:sanctum', 'session.only', 'admin.role', 'admin.staff-area', 'throttle:api'];
        $adminIt = array_merge($adminBase, ['admin.role:admin_it']);
        // Stateless counterpart of $adminIt — no session, so no CSRF. See
        // STATELESS_ADMIN_ROUTES.
        $statelessAdminIt = [$cmsHost, 'auth:sanctum', 'sipp.push.ability', 'admin.role:admin_it', 'throttle:api'];
        $signedRead = [$publicHost, 'throttle:public-read', 'cache.headers', 'api.signature'];
        $adminForbidden = ['api.signature', 'sipp.push.ability'];
        $statelessAdminForbidden = ['api.signature', 'web', 'session.only'];
        $publicForbidden = ['auth:sanctum', 'admin.role'];

        $wpImport = array_merge($adminIt, ['wordpress-import.enabled']);

        return [
            // ── Auth (stateful Sanctum SPA) ──────────────────────────────
            ['GET', 'v1/auth/csrf-token', [$cmsHost, 'web', 'throttle:api'], array_merge($adminForbidden, ['auth:sanctum', 'admin.role'])],
            ['POST', 'v1/auth/login', [$cmsHost, 'web', 'throttle:api', 'throttle:login', 'throttle:login-ip'], $publicForbidden],
            ['POST', 'v1/auth/logout', [$cmsHost, 'web', 'throttle:api', 'auth:sanctum', 'session.only'], $adminForbidden],
            ['GET', 'v1/auth/user', [$cmsHost, 'web', 'throttle:api', 'auth:sanctum', 'session.only'], $adminForbidden],
            ['PUT', 'v1/auth/password', [$cmsHost, 'web', 'throttle:api', 'auth:sanctum', 'session.only', 'admin.role'], $adminForbidden],

            // ── Admin: both tiers (auth + generic admin.role) ───────────
            ['GET', 'v1/admin/dashboard/stats', $adminBase, $adminForbidden],

            ['GET', 'v1/admin/posts', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/posts', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/posts/{post}', $adminBase, $adminForbidden],
            ['PUT', 'v1/admin/posts/{post}', $adminBase, $adminForbidden],
            ['DELETE', 'v1/admin/posts/{post}', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/posts/{post}/restore', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/posts/{post}/duplicate', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/posts/{post}/preview', $adminBase, $adminForbidden],

            ['POST', 'v1/admin/uploads/image', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/uploads/attachment', $adminBase, $adminForbidden],

            ['GET', 'v1/admin/pages', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/pages', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/pages/{post}', $adminBase, $adminForbidden],
            ['PUT', 'v1/admin/pages/{post}', $adminBase, $adminForbidden],
            ['DELETE', 'v1/admin/pages/{post}', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/pages/{post}/restore', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/pages/{post}/duplicate', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/pages/{post}/preview', $adminBase, $adminForbidden],

            ['GET', 'v1/admin/gallery/trash', $adminBase, $adminForbidden],
            ['DELETE', 'v1/admin/gallery/empty-trash', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/gallery/bulk-force-delete', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/gallery/{gallery_item}/restore', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/gallery', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/gallery', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/gallery/{gallery_item}', $adminBase, $adminForbidden],
            ['PUT', 'v1/admin/gallery/{gallery_item}', $adminBase, $adminForbidden],
            ['DELETE', 'v1/admin/gallery/{gallery_item}', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/gallery/batch', $adminBase, $adminForbidden],

            ['GET', 'v1/admin/surveys', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/surveys', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/surveys/{survey}', $adminBase, $adminForbidden],
            ['PUT', 'v1/admin/surveys/{survey}', $adminBase, $adminForbidden],
            ['DELETE', 'v1/admin/surveys/{survey}', $adminBase, $adminForbidden],

            ['GET', 'v1/admin/sipp-schedules', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/sipp-schedules/status', $adminBase, $adminForbidden],
            // The probe performs an outbound third-party HTTP request, so it
            // is POST-only — admin GET requests are read-only (Ticket-005).
            ['POST', 'v1/admin/sipp-schedules/ping', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/sipp-schedules/sync', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/sipp-schedules/import', $statelessAdminIt, $statelessAdminForbidden],

            ['GET', 'v1/admin/media-files/stats', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/media-files/trash', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/empty-trash', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-delete', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-force-delete', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-restore', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-favorite', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-trash', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-download', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-rename', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/uploads', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/uploads/{uploadId}/chunks/{chunkIndex}', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/uploads/{uploadId}/complete', $adminBase, $adminForbidden],
            ['DELETE', 'v1/admin/media-files/uploads/{uploadId}', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/media-files', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/media-files/{media_file}', $adminBase, $adminForbidden],
            ['PATCH', 'v1/admin/media-files/{mediaFile}', $adminBase, $adminForbidden],
            ['DELETE', 'v1/admin/media-files/{mediaFile}', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/media-files/{mediaFile}/trash', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/{mediaFile}/restore', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/media-files/{mediaFile}/usage', $adminBase, $adminForbidden],
            ['PATCH', 'v1/admin/media-files/{mediaFile}/rename', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/{mediaFile}/replace', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/media-files/{mediaFile}/download', $adminBase, $adminForbidden],

            ['GET', 'v1/admin/rss-feeds', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/rss-feeds/status', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/rss-feeds/sync', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/youtube-feed', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/youtube-feed/status', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/youtube-feed/sync', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/visitors/overview', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/visitors/breakdown', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/visitors', $adminBase, $adminForbidden],

            // ── Admin: admin_it only ─────────────────────────────────────
            ['PUT', 'v1/admin/menus/reorder', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/menus', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/menus', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/menus/{menu}', $adminIt, $adminForbidden],
            ['PUT', 'v1/admin/menus/{menu}', $adminIt, $adminForbidden],
            ['DELETE', 'v1/admin/menus/{menu}', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/applications', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/applications', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/applications/{application}', $adminIt, $adminForbidden],
            ['PUT', 'v1/admin/applications/{application}', $adminIt, $adminForbidden],
            ['DELETE', 'v1/admin/applications/{application}', $adminIt, $adminForbidden],

            ['POST', 'v1/admin/case-statistics/sync', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/case-statistics/import', $statelessAdminIt, $statelessAdminForbidden],
            ['GET', 'v1/admin/case-statistics/import-capabilities', $statelessAdminIt, $statelessAdminForbidden],
            ['GET', 'v1/admin/case-statistics', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/case-statistics', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/case-statistics/{case_statistic}', $adminIt, $adminForbidden],
            ['PUT', 'v1/admin/case-statistics/{case_statistic}', $adminIt, $adminForbidden],
            ['DELETE', 'v1/admin/case-statistics/{case_statistic}', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/users', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/users', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/users/{user}', $adminIt, $adminForbidden],
            ['PUT', 'v1/admin/users/{user}', $adminIt, $adminForbidden],
            ['DELETE', 'v1/admin/users/{user}', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/system-updates', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/system-updates/check', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/system-updates/install', $adminIt, $adminForbidden],
            // system-updates/rollback route removed in TICKET-11 (ADR-005).
            ['GET', 'v1/admin/system-updates/{systemUpdate}', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/wordpress-import/status', $wpImport, $adminForbidden],
            ['POST', 'v1/admin/wordpress-import/analyze', $wpImport, $adminForbidden],
            ['POST', 'v1/admin/wordpress-import/dry-run', $wpImport, $adminForbidden],
            ['POST', 'v1/admin/wordpress-import/import', $wpImport, $adminForbidden],
            ['POST', 'v1/admin/wordpress-import/import-media', $wpImport, $adminForbidden],
            ['GET', 'v1/admin/wordpress-import/runs/{importRun}', $wpImport, $adminForbidden],

            ['GET', 'v1/admin/audit-logs', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/audit-logs/{audit_log}', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/settings', $adminIt, $adminForbidden],
            ['PUT', 'v1/admin/settings', $adminIt, $adminForbidden],

            ['GET', 'v1/admin/collections', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/collections', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/collections/{collection}', $adminBase, $adminForbidden],
            ['PUT', 'v1/admin/collections/{collection}', $adminIt, $adminForbidden],
            ['DELETE', 'v1/admin/collections/{collection}', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/collections/{collection}/media', $adminIt, $adminForbidden],
            ['DELETE', 'v1/admin/collections/{collection}/media', $adminIt, $adminForbidden],
            ['GET', 'v1/admin/collections/{collection}/media', $adminBase, $adminForbidden],

            // ── Health / status (no auth, no signature) ──────────────────
            ['GET', 'v1/health', [$publicHost, 'throttle:60,1'], ['auth:sanctum', 'api.signature', 'admin.role', 'web']],
            ['GET', 'v1/status', [$publicHost, 'throttle:30,1'], ['auth:sanctum', 'api.signature', 'admin.role', 'web']],

            // ── Public signed reads ──────────────────────────────────────
            ['GET', 'v1/public/navigation', $signedRead, $publicForbidden],
            ['GET', 'v1/public/homepage', $signedRead, $publicForbidden],
            ['GET', 'v1/public/chrome', $signedRead, $publicForbidden],
            ['GET', 'v1/public/posts', $signedRead, $publicForbidden],
            ['GET', 'v1/public/posts/{post}', $signedRead, $publicForbidden],
            ['GET', 'v1/public/pages/{post}', $signedRead, $publicForbidden],
            ['GET', 'v1/public/applications', $signedRead, $publicForbidden],
            ['GET', 'v1/public/gallery', $signedRead, $publicForbidden],
            ['GET', 'v1/public/case-statistics', $signedRead, $publicForbidden],
            ['GET', 'v1/public/surveys/latest', $signedRead, $publicForbidden],
            ['GET', 'v1/public/search', array_merge($signedRead, ['throttle:30,1']), $publicForbidden],
            ['GET', 'v1/public/jadwal-sidang', $signedRead, $publicForbidden],
            ['GET', 'v1/public/rss', $signedRead, $publicForbidden],
            ['GET', 'v1/public/previews/posts/{post}', array_merge($signedRead, ['signed']), $publicForbidden],
            ['GET', 'v1/public/previews/pages/{post}', array_merge($signedRead, ['signed']), $publicForbidden],
            ['POST', 'v1/public/visitors', array_merge($signedRead, ['throttle:10,1']), $publicForbidden],
        ];
    }

    private function route(string $method, string $uri): Route
    {
        // routes/api.php is registered under the global "api" prefix.
        $pinned = 'api/'.$uri;

        foreach (RouteFacade::getRoutes() as $route) {
            if (in_array(strtoupper($method), $route->methods(), true) && $route->uri() === $pinned) {
                return $route;
            }
        }

        $this->fail("Route not found in the route collection: {$method} {$uri}");
    }

    /**
     * Send a request to an explicit host so the host boundary can be probed
     * without a DNS entry: the absolute URL sets the Host header.
     *
     * @param  array<string, string>  $headers
     */
    private function hostRequest(string $method, string $path, string $host, bool $json, array $headers = []): TestResponse
    {
        $url = 'https://'.$host.$path;
        $method = strtoupper($method);

        if ($json && $method === 'GET') {
            return $this->withHeaders($headers)->getJson($url);
        }

        if ($json && $method === 'POST') {
            return $this->withHeaders($headers)->postJson($url, []);
        }

        if ($method === 'GET') {
            return $this->withHeaders($headers)->get($url);
        }

        return $this->withHeaders($headers)->post($url);
    }

    /**
     * Only the stateful browser-session endpoints need the CMS Origin. The
     * Filament panel and the cutover routes are operator surfaces served by
     * the admin API host itself.
     *
     * @return array<string, string>
     */
    private function originHeadersFor(string $path): array
    {
        if (str_starts_with($path, '/api/v1/') || $path === '/sanctum/csrf-cookie') {
            return ['Origin' => self::CMS_ORIGIN];
        }

        return [];
    }

    /**
     * One-line response excerpt for failure messages.
     */
    private function bodySnippet(TestResponse $response): string
    {
        $body = (string) $response->getContent();

        return substr(trim((string) preg_replace('/\s+/', ' ', $body)), 0, 120);
    }
}
