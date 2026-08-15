<?php

namespace Tests\Feature\Updater;

use App\Jobs\RunSystemUpdate;
use App\Models\SystemUpdate;
use App\Services\Updater\UpdaterException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * A1: the job always attempts signature verification; ArtifactVerifier owns
 * the enabled+empty-key fail-closed decision.
 */
class RunSystemUpdateSignatureGateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->ensureDir(storage_path('app/updates/downloads'));
    }

    public function test_enabled_updater_with_empty_signing_key_fails_closed(): void
    {
        $this->fakeRelease();

        config([
            'updater.enabled' => true,
            'updater.release_signing_public_key' => '',
            'updater.github_token' => null,
            'updater.current_version' => '1.0.0',
            'updater.queue' => 'updates',
        ]);

        $update = SystemUpdate::create(['version' => '2.0.0', 'status' => 'queued', 'channel' => 'stable', 'started_at' => now()]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('release signing key required');

        app()->call([new RunSystemUpdate($update->id), 'handle']);
    }

    public function test_disabled_updater_with_empty_key_stays_checksum_only(): void
    {
        $this->fakeRelease();

        config([
            'updater.enabled' => false,
            'updater.release_signing_public_key' => '',
            'updater.github_token' => null,
            'updater.current_version' => '1.0.0',
            'updater.queue' => 'updates',
        ]);

        $update = SystemUpdate::create(['version' => '2.0.0', 'status' => 'queued', 'channel' => 'stable', 'started_at' => now()]);

        // Signature gate must pass (disabled + no key skips); the run then
        // dies on the tar-safety check because the fake artifact is not a tar.
        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Invalid tar archive');

        app()->call([new RunSystemUpdate($update->id), 'handle']);
    }

    public function test_configured_key_without_sig_asset_is_rejected(): void
    {
        $this->fakeRelease();

        config([
            'updater.enabled' => true,
            'updater.release_signing_public_key' => 'some-key',
            'updater.github_token' => null,
            'updater.current_version' => '1.0.0',
            'updater.queue' => 'updates',
        ]);

        $update = SystemUpdate::create(['version' => '2.0.0', 'status' => 'queued', 'channel' => 'stable', 'started_at' => now()]);

        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('no .sig asset');

        app()->call([new RunSystemUpdate($update->id), 'handle']);
    }

    private function fakeRelease(): void
    {
        $artifact = 'not-a-tar';
        $sha256 = hash('sha256', $artifact);

        Http::fake([
            'api.github.com/repos/kwanter/web-cms/releases/latest' => Http::response([
                'tag_name' => 'v2.0.0',
                'html_url' => 'https://github.com/kwanter/web-cms/releases/tag/v2.0.0',
                'published_at' => '2026-08-15T00:00:00Z',
                'assets' => [
                    [
                        'name' => 'web-cms-2.0.0.tar.gz',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v2.0.0/web-cms-2.0.0.tar.gz',
                    ],
                    [
                        'name' => 'web-cms-2.0.0.sha256',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v2.0.0/web-cms-2.0.0.sha256',
                    ],
                ],
            ], 200),
            'github.com/*/web-cms-2.0.0.tar.gz' => Http::response($artifact, 200),
            'github.com/*/web-cms-2.0.0.sha256' => Http::response($sha256.'  web-cms-2.0.0.tar.gz'.PHP_EOL, 200),
        ]);
    }

    private function ensureDir(string $path): void
    {
        if (! is_dir($path)) {
            mkdir($path, 0777, true);
        }
    }
}
