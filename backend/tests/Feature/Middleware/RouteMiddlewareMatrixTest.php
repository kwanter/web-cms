<?php

declare(strict_types=1);

namespace Tests\Feature\Middleware;

use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as RouteFacade;
use Tests\TestCase;

/**
 * Pins every route in routes/api.php to its authorization tier. The admin
 * group repeats admin.role tiers per route line (20+ repetitions), so a
 * forgotten tier or a group refactor that silently widens access must fail
 * here before it ships. Update rows in lockstep with routes/api.php — a
 * failing row means the route matrix changed, not that the test is stale.
 */
class RouteMiddlewareMatrixTest extends TestCase
{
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
                foreach (['auth:sanctum', 'admin.role:admin_it', 'throttle:api'] as $token) {
                    $this->assertContains($token, $middleware, $route->uri()." lost [{$token}].");
                }

                $this->assertNotContains(
                    'web',
                    $middleware,
                    $route->uri().' must stay stateless: a token-only client cannot satisfy CSRF.',
                );

                $this->assertNotContains(
                    'api.signature',
                    $middleware,
                    $route->uri().' must not use the public read signature.',
                );

                continue;
            }

            foreach (['web', 'auth:sanctum', 'admin.role', 'admin.staff-area', 'throttle:api'] as $token) {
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
                'api.signature',
                $route->gatherMiddleware(),
                $route->uri().' lost the [api.signature] guard.',
            );
        }
    }

    /**
     * @return list<array{0: string, 1: string, 2: list<string>, 3: list<string>}>
     */
    private function rows(): array
    {
        $adminBase = ['web', 'auth:sanctum', 'admin.role', 'admin.staff-area', 'throttle:api'];
        $adminIt = array_merge($adminBase, ['admin.role:admin_it']);
        // Stateless counterpart of $adminIt — no session, so no CSRF. See
        // STATELESS_ADMIN_ROUTES.
        $statelessAdminIt = ['auth:sanctum', 'admin.role:admin_it', 'throttle:api'];
        $signedRead = ['throttle:public-read', 'cache.headers', 'api.signature'];
        $adminForbidden = ['api.signature'];
        $statelessAdminForbidden = array_merge($adminForbidden, ['web']);
        $publicForbidden = ['auth:sanctum', 'admin.role'];

        $wpImport = array_merge($adminIt, ['wordpress-import.enabled']);

        return [
            // ── Auth (stateful Sanctum SPA) ──────────────────────────────
            ['POST', 'v1/auth/login', ['web', 'throttle:api', 'throttle:login', 'throttle:login-ip'], $publicForbidden],
            ['POST', 'v1/auth/logout', ['web', 'throttle:api', 'auth:sanctum'], $adminForbidden],
            ['GET', 'v1/auth/user', ['web', 'throttle:api', 'auth:sanctum'], $adminForbidden],
            ['PUT', 'v1/auth/password', ['web', 'throttle:api', 'auth:sanctum', 'admin.role'], $adminForbidden],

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
            ['POST', 'v1/admin/sipp-schedules/sync', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/sipp-schedules/import', $statelessAdminIt, $statelessAdminForbidden],

            ['GET', 'v1/admin/media-files/stats', $adminBase, $adminForbidden],
            ['GET', 'v1/admin/media-files/trash', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/empty-trash', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-delete', $adminIt, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-restore', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-favorite', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-trash', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-download', $adminBase, $adminForbidden],
            ['POST', 'v1/admin/media-files/bulk-rename', $adminBase, $adminForbidden],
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
            ['GET', 'v1/health', ['throttle:60,1'], ['auth:sanctum', 'api.signature', 'admin.role', 'web']],
            ['GET', 'v1/status', ['throttle:30,1'], ['auth:sanctum', 'api.signature', 'admin.role', 'web']],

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
}
