<?php

namespace Tests\Feature\Updater;

use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SystemUpdateCheckApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ValidateCsrfToken::class);
    }

    public function test_check_returns_json_error_when_release_lookup_fails(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        Http::fake([
            'api.github.com/repos/*/releases/latest' => Http::response(['message' => 'Not Found'], 404),
        ]);

        $this->actingAs($user)
            ->postJson('/api/v1/admin/system-updates/check')
            ->assertStatus(502)
            ->assertJsonPath('message', 'GitHub release lookup failed: HTTP 404');
    }

    public function test_check_returns_release_body_with_changelog(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        Http::fake([
            'api.github.com/repos/*/releases/latest' => Http::response([
                'tag_name' => 'v1.2.0',
                'html_url' => 'https://github.com/kwanter/web-cms/releases/tag/v1.2.0',
                'published_at' => '2026-06-20T00:00:00Z',
                'body' => "## Highlights\n- Visitor analytics\n- WordPress importer multi-source",
                'assets' => [
                    ['name' => 'web-cms-1.2.0.tar.gz', 'browser_download_url' => 'https://example.com/a.tar.gz', 'url' => 'https://api.github.com/a'],
                    ['name' => 'web-cms-1.2.0.sha256', 'browser_download_url' => 'https://example.com/a.sha256', 'url' => 'https://api.github.com/a.sha'],
                    ['name' => 'manifest.json', 'browser_download_url' => 'https://example.com/m.json', 'url' => 'https://api.github.com/m'],
                ],
            ], 200),
        ]);

        $response = $this->actingAs($user)
            ->postJson('/api/v1/admin/system-updates/check')
            ->assertOk();

        $response->assertJsonPath('latest.body', "## Highlights\n- Visitor analytics\n- WordPress importer multi-source");
        $response->assertJsonPath('latest.version', '1.2.0');
    }

    public function test_index_exposes_cached_auto_check_when_present(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        Cache::put('updater:auto-check', [
            'checked_at' => now()->toIso8601String(),
            'latest_version' => '1.2.0',
            'current_version' => '1.1.0',
            'update_available' => true,
            'release_url' => 'https://github.com/kwanter/web-cms/releases/tag/v1.2.0',
            'published_at' => '2026-06-20T00:00:00Z',
            'body' => 'changelog',
        ], now()->addHours(6));

        $response = $this->actingAs($user)
            ->getJson('/api/v1/admin/system-updates/')
            ->assertOk();

        $response->assertJsonPath('auto_check.update_available', true);
        $response->assertJsonPath('auto_check.latest_version', '1.2.0');
        $response->assertJsonPath('auto_check.body', 'changelog');
    }

    public function test_auto_check_command_caches_release_summary(): void
    {
        Http::fake([
            'api.github.com/repos/*/releases/latest' => Http::response([
                'tag_name' => 'v2.0.0',
                'html_url' => 'https://github.com/kwanter/web-cms/releases/tag/v2.0.0',
                'published_at' => '2026-06-21T00:00:00Z',
                'body' => 'release notes',
                'assets' => [
                    ['name' => 'web-cms-2.0.0.tar.gz', 'browser_download_url' => 'https://example.com/a.tar.gz', 'url' => 'https://api.github.com/a'],
                    ['name' => 'web-cms-2.0.0.sha256', 'browser_download_url' => 'https://example.com/a.sha256', 'url' => 'https://api.github.com/a.sha'],
                ],
            ], 200),
        ]);

        $this->artisan('updater:auto-check')->assertSuccessful();

        $cached = Cache::get('updater:auto-check');
        $this->assertIsArray($cached);
        $this->assertSame('2.0.0', $cached['latest_version']);
        $this->assertTrue($cached['update_available']);
        $this->assertSame('release notes', $cached['body']);
    }

    public function test_auto_check_caches_error_when_github_returns_404(): void
    {
        Http::fake([
            'api.github.com/repos/*/releases/latest' => Http::response(['message' => 'Not Found'], 404),
        ]);

        $this->artisan('updater:auto-check')->assertSuccessful();

        $cached = Cache::get('updater:auto-check');
        $this->assertIsArray($cached);
        $this->assertStringContainsString('404', $cached['error']);
    }

    public function test_private_repo_check_sends_github_token_and_prefers_api_asset_url(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        config([
            'updater.github_token' => 'secret-token',
            'updater.github_repo' => 'kwanter/web-cms',
        ]);

        Http::fake([
            'api.github.com/repos/kwanter/web-cms/releases/latest' => Http::response([
                'tag_name' => 'v1.3.0',
                'html_url' => 'https://github.com/kwanter/web-cms/releases/tag/v1.3.0',
                'published_at' => '2026-06-21T00:00:00Z',
                'body' => 'private release notes',
                'assets' => [
                    [
                        'name' => 'web-cms-1.3.0.tar.gz',
                        'browser_download_url' => 'https://example.com/public-a.tar.gz',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/1',
                    ],
                    [
                        'name' => 'web-cms-1.3.0.sha256',
                        'browser_download_url' => 'https://example.com/public-a.sha256',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/2',
                    ],
                    [
                        'name' => 'manifest.json',
                        'browser_download_url' => 'https://example.com/m.json',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/3',
                    ],
                ],
            ], 200),
        ]);

        $response = $this->actingAs($user)
            ->postJson('/api/v1/admin/system-updates/check')
            ->assertOk();

        $response->assertJsonPath('latest.version', '1.3.0');
        $response->assertJsonPath('latest.body', 'private release notes');

        Http::assertSent(function ($request, $response) {
            return $request->url() === 'https://api.github.com/repos/kwanter/web-cms/releases/latest'
                && $request->header('Authorization') === ['Bearer secret-token']
                && $response->json('tag_name') === 'v1.3.0';
        });
    }

    public function test_public_repo_check_omits_github_token_and_uses_browser_download_url(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        config([
            'updater.github_token' => null,
            'updater.github_repo' => 'kwanter/web-cms',
        ]);

        Http::fake([
            'api.github.com/repos/kwanter/web-cms/releases/latest' => Http::response([
                'tag_name' => 'v1.5.0',
                'html_url' => 'https://github.com/kwanter/web-cms/releases/tag/v1.5.0',
                'published_at' => '2026-06-21T00:00:00Z',
                'body' => 'public release notes',
                'assets' => [
                    [
                        'name' => 'web-cms-1.5.0.tar.gz',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v1.5.0/web-cms-1.5.0.tar.gz',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/20',
                    ],
                    [
                        'name' => 'web-cms-1.5.0.sha256',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v1.5.0/web-cms-1.5.0.sha256',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/21',
                    ],
                ],
            ], 200),
        ]);

        $response = $this->actingAs($user)
            ->postJson('/api/v1/admin/system-updates/check')
            ->assertOk();

        $response->assertJsonPath('latest.version', '1.5.0');

        Http::assertSent(function ($request, $response) {
            return $request->url() === 'https://api.github.com/repos/kwanter/web-cms/releases/latest'
                && ! $request->hasHeader('Authorization');
        });
    }
}
