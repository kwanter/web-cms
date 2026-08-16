<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\User;
use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\TestCase;

/**
 * Round-9 Task 4: programmatic 401/403 matrix over every /api/v1/admin route.
 *
 * For each route: unauthenticated -> 401; staff_humas on an admin_it-only
 * route -> 403; staff_humas on an open-tier route and admin_it everywhere ->
 * past auth (any status except 401/403). Route params are substituted with 1;
 * authenticated requests may 404 (missing model) or 422 (validation) — both
 * prove the auth layer passed, which is all this matrix asserts.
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
            if ($adminOnly && ! str_contains($path, '/1') && $status !== 403) {
                // Unbound admin_it-only routes prove the role middleware fires.
                $failures[] = "staff_humas on admin_it-only {$method} {$path}: expected 403, got {$status}";
            } elseif ($adminOnly && str_contains($path, '/1') && ! in_array($status, [403, 404], true)) {
                // Bound routes: model binding 404s (missing id) before the role
                // check — blocked either way, and 404 hides resource existence.
                $failures[] = "staff_humas on admin_it-only bound {$method} {$path}: expected 403/404, got {$status}";
            } elseif (! $adminOnly && in_array($status, [401, 403], true)) {
                $failures[] = "staff_humas on open-tier {$method} {$path}: expected past auth, got {$status}";
            }
        }

        $this->app->make('auth')->forgetGuards();
        $this->actingAs(User::factory()->admin()->create());
        // system-updates install/rollback additionally abort 403 when the
        // updater feature flag is off (config updater.enabled) — an auth-passed
        // feature gate, not a role failure. The role middleware itself is
        // proven by the staff phase above (unbound routes must 403 there).
        $configGated = ['POST /api/v1/admin/system-updates/install', 'POST /api/v1/admin/system-updates/rollback'];
        foreach ($routes as [$method, $path]) {
            $status = $this->json($method, $path)->status();
            $allowed = in_array("{$method} {$path}", $configGated, true) ? [401] : [401, 403];
            if (in_array($status, $allowed, true)) {
                $failures[] = "admin_it on {$method} {$path}: expected past auth, got {$status}";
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
            $method = collect($route->methods())->first(fn ($m) => $m !== 'HEAD' && $m !== 'OPTIONS');
            if ($method === null) {
                continue;
            }
            $adminOnly = collect($route->gatherMiddleware())
                ->contains(fn ($m) => str_contains($m, 'admin.role:admin_it'));
            $routes[] = [$method, '/'.preg_replace('/\{[^}]+\}/', '1', $uri), $adminOnly];
        }

        return $routes;
    }
}
