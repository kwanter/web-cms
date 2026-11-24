<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\User;
use App\Support\SippPushToken;
use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\TestCase;

/**
 * Round-9 Task 4: programmatic 401/403 matrix over every /api/v1/admin route.
 *
 * For each route: unauthenticated -> 401; staff_humas may pass only the
 * approved content areas (subject to existing admin_it route gates); and
 * admin_it passes all routes. Route params are substituted with 1; authenticated
 * requests may 404 (missing model) or 422 (validation) — both prove the auth
 * layer passed, which is all this matrix asserts.
 *
 * Iterates the live route table inside the test (not a data provider) so new
 * admin routes are covered automatically. Runs as three phase passes because
 * actingAs() persists for the remainder of a test — auth states must not
 * interleave within one route's probes.
 */
class AdminRouteAuthMatrixTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware([VerifyCsrfToken::class, ThrottleRequests::class]);
    }

    public function test_admin_route_auth_matrix(): void
    {
        $failures = [];
        $routes = $this->adminRoutes();
        $checked = count($routes);
        $this->assertGreaterThan(0, $checked, 'no admin routes found — route table empty?');

        foreach ($routes as [$method, $path]) {
            $status = $this->json($method, $path)->status();
            if ($status !== 401) {
                $failures[] = "unauth {$method} {$path}: expected 401, got {$status}";
            }
        }

        $this->app->make('auth')->forgetGuards();
        $this->actingAs(User::factory()->staff()->create());
        foreach ($routes as [$method, $path, $adminOnly]) {
            $status = $this->json($method, $path)->status();
            $staffAllowed = ! $adminOnly && $this->staffMayAccess($method, $path);
            $boundMissingResource = str_contains($path, '/1') && $status === 404;

            if ($staffAllowed && in_array($status, [401, 403], true)) {
                $failures[] = "staff_humas on allowed {$method} {$path}: expected past auth, got {$status}";
            } elseif (! $staffAllowed && $status !== 403 && ! $boundMissingResource) {
                $failures[] = "staff_humas on denied {$method} {$path}: expected 403/404, got {$status}";
            }
        }

        $this->app->make('auth')->forgetGuards();
        $this->flushSession();
        $admin = User::factory()->admin()->create();
        $this->actingAs($admin);
        // system-updates install/rollback additionally abort 403 when the
        // updater feature flag is off (config updater.enabled) — an auth-passed
        // feature gate, not a role failure. The role middleware itself is
        // proven by the staff phase above (unbound routes must 403 there).
        $configGated = ['POST /api/v1/admin/system-updates/install', 'POST /api/v1/admin/system-updates/rollback'];
        $pushTokenRoutes = [
            'POST /api/v1/admin/sipp-schedules/import',
            'GET /api/v1/admin/case-statistics/import-capabilities',
            'POST /api/v1/admin/case-statistics/import',
        ];
        foreach ($routes as [$method, $path]) {
            if (in_array("{$method} {$path}", $pushTokenRoutes, true)) {
                continue;
            }
            $status = $this->json($method, $path)->status();
            $allowed = in_array("{$method} {$path}", $configGated, true) ? [401] : [401, 403];
            if (in_array($status, $allowed, true)) {
                $failures[] = "admin_it on {$method} {$path}: expected past auth, got {$status}";
            }
        }

        // Stateless push-import routes intentionally reject browser sessions and
        // require a SIPP push personal access token instead.
        $this->app->make('auth')->forgetGuards();
        $this->flushSession();
        $pushToken = $admin->createToken('office-sync', SippPushToken::abilities())->plainTextToken;
        foreach ($routes as [$method, $path]) {
            if (! in_array("{$method} {$path}", $pushTokenRoutes, true)) {
                continue;
            }
            $status = $this->withToken($pushToken)->json($method, $path)->status();
            if (in_array($status, [401, 403], true)) {
                $failures[] = "admin_it push token on {$method} {$path}: expected past auth, got {$status}";
            }
        }

        $this->assertSame([], $failures, sprintf('auth matrix failures (%d routes checked):%s%s', $checked, PHP_EOL, implode(PHP_EOL, $failures)));
    }

    /**
     * @return array<int, array{0: string, 1: string, 2: bool}>
     */
    private function adminRoutes(): array
    {
        $routes = [];
        foreach ($this->app['router']->getRoutes() as $route) {
            $uri = $route->uri();
            if (! str_starts_with($uri, 'api/v1/admin')) {
                continue;
            }
            $adminOnly = collect($route->gatherMiddleware())
                ->contains(fn ($m) => str_contains($m, 'admin.role:admin_it'));
            foreach ($route->methods() as $method) {
                if (in_array($method, ['HEAD', 'OPTIONS'], true)) {
                    continue;
                }

                $routes[] = [$method, '/'.preg_replace('/\{[^}]+\}/', '1', $uri), $adminOnly];
            }
        }

        return $routes;
    }

    private function staffMayAccess(string $method, string $path): bool
    {
        $prefix = '/api/v1/admin/';
        if (! str_starts_with($path, $prefix)) {
            return false;
        }

        $area = explode('/', substr($path, strlen($prefix)), 2)[0];
        if ($area === 'uploads') {
            return $method === 'POST' && in_array($path, [
                '/api/v1/admin/uploads/image',
                '/api/v1/admin/uploads/attachment',
            ], true);
        }

        if (! in_array($area, ['posts', 'gallery', 'media-files', 'collections'], true)) {
            return false;
        }

        return $area !== 'collections' || in_array($method, ['GET', 'HEAD'], true);
    }
}
