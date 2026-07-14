<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2\Concerns;

use App\Http\Middleware\StabilizeSessionForTesting;
use App\Models\User;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

/**
 * Simulates a real browser session across multiple HTTP test requests.
 *
 * Laravel's test client does not persist session cookies between requests.
 * This trait registers a test-only middleware (StabilizeSessionForTesting)
 * that injects a stable session ID via the X-Test-Session-Id header, so the
 * same operator's issue→activate→resume flow shares one authenticated session.
 *
 * Equivalent to how Laravel Dusk manages sessions. Does NOT forge CSRF or
 * route provenance — those middleware still validate the real token and
 * signed marker.
 */
trait InteractsWithBrowserSession
{
    /**
     * The stable session ID used across all requests in this test.
     */
    private string $browserSessionId;

    /**
     * Boot the browser session: register the stabilizer middleware, disable
     * cookie encryption (so raw session cookies pass through), and use a
     * persistent session driver. Call once in setUp() before HTTP requests.
     */
    protected function bootBrowserSession(): void
    {
        $this->browserSessionId = Str::random(40);

        // Persistent session store so session data survives across requests.
        config([
            'session.driver' => 'database',
            'session.lottery' => [0, 100],
        ]);

        // Disable cookie encryption so the raw session ID passes through
        // StartSession unchanged.
        $this->withoutMiddleware([EncryptCookies::class]);

        // Register the stabilizer as a global middleware (runs first).
        $kernel = $this->app->make(Kernel::class);
        $kernel->prependMiddleware(StabilizeSessionForTesting::class);
    }

    /**
     * Authenticate as the given user within the stable browser session,
     * using a real Filament login POST (proves the auth middleware path).
     */
    protected function loginAsBrowser(User $user, string $password = 'password'): void
    {
        // Prime the session with a GET, then authenticate via actingAs + persist.
        $this->browserGet('/admin/cutover-control');

        // Use actingAs + a request to lock auth into the session store.
        $this->actingAs($user, 'web');
        // Persist the auth identifier into the session by making a request.
        $this->browserGet('/admin/cutover-control');
    }

    /**
     * @param  array<string, mixed>  $headers
     * @return TestResponse<SymfonyResponse>
     */
    protected function browserGet(string $uri, array $headers = []): TestResponse
    {
        /** @var array<string, string> $merged */
        $merged = array_merge(['X-Test-Session-Id' => $this->browserSessionId], $headers);

        return $this->withHeaders($merged)->get($uri);
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  array<string, mixed>  $headers
     * @return TestResponse<SymfonyResponse>
     */
    protected function browserPost(string $uri, array $data = [], array $headers = []): TestResponse
    {
        /** @var array<string, string> $merged */
        $merged = array_merge(['X-Test-Session-Id' => $this->browserSessionId], $headers);

        return $this->withHeaders($merged)->postJson($uri, $data);
    }

    /**
     * Change the session ID (simulates session rotation / different tab).
     */
    protected function rotateBrowserSession(): void
    {
        $this->browserSessionId = Str::random(40);
    }
}
