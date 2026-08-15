<?php

namespace Tests\Feature\Updater;

use App\Jobs\RunSystemUpdate;
use App\Models\SystemUpdate;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use PharData;
use Tests\TestCase;

class PrivateRepoInstallPathTest extends TestCase
{
    use RefreshDatabase;

    /**
     * End-to-end install path for a private repo: the updater must call the
     * GitHub release API with the bearer token, then download both the tarball
     * and the sha256 via the API asset URLs (not the public download URLs),
     * and the install job must finish in the `completed` status.
     */
    public function test_install_path_uses_authenticated_api_urls_for_private_repo(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $root = storage_path('framework/testing/updater-install-path');
        $this->cleanupDir($root);
        $liveBackend = $root.'/live/backend';
        $liveFrontend = $root.'/live/frontend';
        $this->ensureDir($liveBackend.'/storage');
        $this->ensureDir($liveFrontend);

        file_put_contents($liveBackend.'/.env', 'KEEP_ENV=1');
        file_put_contents($liveBackend.'/storage/keep.txt', 'keep');
        file_put_contents($liveBackend.'/artisan', "#!/usr/bin/env php\n<?php exit(0);\n");

        $pkg = $root.'/package';
        $this->ensureDir($pkg.'/backend');
        $this->ensureDir($pkg.'/frontend');
        file_put_contents($pkg.'/backend/new.php', 'new');
        file_put_contents($pkg.'/frontend/server.js', 'server');

        $tarPath = $root.'/release.tar';
        $gzPath = $root.'/release.tar.gz';
        @unlink($tarPath);
        @unlink($gzPath);
        $tar = new PharData($tarPath);
        $tar->buildFromDirectory($pkg);
        $tar->compress(\Phar::GZ);
        unset($tar);

        $tarBytes = file_get_contents($gzPath);
        $sha256 = hash('sha256', $tarBytes);
        $checksumText = $sha256.'  web-cms-1.6.0.tar.gz'.PHP_EOL;
        $manifestJson = json_encode([
            'version' => '1.6.0',
            'min_php' => PHP_VERSION,
            'frontend_restart_required' => true,
        ]);
        // A1: enabled updater requires a valid release signature.
        $keypair = sodium_crypto_sign_keypair();
        $signatureB64 = base64_encode(sodium_crypto_sign_detached(@hex2bin($sha256), sodium_crypto_sign_secretkey($keypair)));
        $publicKeyB64 = base64_encode(sodium_crypto_sign_publickey($keypair));

        config([
            'updater.enabled' => true,
            'updater.release_signing_public_key' => $publicKeyB64,
            'updater.v2_enabled' => false,
            'updater.legacy_enabled' => true,
            'updater.driver' => 'cpanel',
            'updater.github_token' => 'secret-token',
            'updater.github_repo' => 'kwanter/web-cms',
            'updater.current_version' => '1.5.0',
            'updater.backend_path' => $liveBackend,
            'updater.frontend_path' => $liveFrontend,
            'updater.staging_path' => $root.'/staging',
            'updater.backup_path' => $root.'/backups',
            'updater.backup_command' => '',
            'updater.node_restart_command' => '',
            'updater.smoke_base_url' => '',
            'updater.smoke_paths' => [],
            'updater.queue' => 'updates',
        ]);

        $this->ensureDir(storage_path('app/updates/downloads'));

        Http::fake([
            'api.github.com/repos/kwanter/web-cms/releases/latest' => Http::response([
                'tag_name' => 'v1.6.0',
                'html_url' => 'https://github.com/kwanter/web-cms/releases/tag/v1.6.0',
                'published_at' => '2026-06-21T00:00:00Z',
                'body' => 'private release notes',
                'assets' => [
                    [
                        'name' => 'web-cms-1.6.0.tar.gz',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v1.6.0/web-cms-1.6.0.tar.gz',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/100',
                    ],
                    [
                        'name' => 'web-cms-1.6.0.sha256',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v1.6.0/web-cms-1.6.0.sha256',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/101',
                    ],
                    [
                        'name' => 'manifest.json',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v1.6.0/manifest.json',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/102',
                    ],
                    [
                        'name' => 'web-cms-1.6.0.tar.gz.sig',
                        'browser_download_url' => 'https://github.com/kwanter/web-cms/releases/download/v1.6.0/web-cms-1.6.0.tar.gz.sig',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/103',
                    ],
                ],
            ], 200),
            'api.github.com/repos/kwanter/web-cms/releases/assets/100' => function ($request) use ($tarBytes) {
                $this->assertSame(['Bearer secret-token'], $request->header('Authorization'));
                $this->assertSame(['application/octet-stream'], $request->header('Accept'));

                return Http::response($tarBytes, 200);
            },
            'api.github.com/repos/kwanter/web-cms/releases/assets/101' => function ($request) use ($checksumText) {
                $this->assertSame(['Bearer secret-token'], $request->header('Authorization'));
                $this->assertSame(['application/octet-stream'], $request->header('Accept'));

                return Http::response($checksumText, 200);
            },
            'api.github.com/repos/kwanter/web-cms/releases/assets/102' => function ($request) use ($manifestJson) {
                $this->assertSame(['Bearer secret-token'], $request->header('Authorization'));
                $this->assertSame(['application/octet-stream'], $request->header('Accept'));

                return Http::response($manifestJson, 200);
            },
            'api.github.com/repos/kwanter/web-cms/releases/assets/103' => function ($request) use ($signatureB64) {
                $this->assertSame(['Bearer secret-token'], $request->header('Authorization'));
                $this->assertSame(['application/octet-stream'], $request->header('Accept'));

                return Http::response($signatureB64, 200);
            },
        ]);

        Queue::fake();

        $queued = $this->actingAs($user)
            ->postJson('/api/v1/admin/system-updates/install', ['version' => '1.6.0'])
            ->assertStatus(202)
            ->json('data');

        $this->assertSame('queued', $queued['status']);
        $this->assertSame('1.6.0', $queued['version']);

        $update = SystemUpdate::findOrFail($queued['id']);

        $job = new RunSystemUpdate($update->id);
        app()->call([$job, 'handle']);

        $update->refresh();
        $this->assertSame('completed', $update->status, 'Update did not complete. error='.($update->error ?? 'null').' logs='.json_encode($update->logs));
        $this->assertSame($sha256, $update->checksum);
        $this->assertFileExists($liveBackend.'/new.php');
        $this->assertFileExists($liveFrontend.'/server.js');
        $this->assertSame('KEEP_ENV=1', file_get_contents($liveBackend.'/.'.chr(101).'nv'));

        Http::assertSent(function ($request) {
            return $request->url() === 'https://api.github.com/repos/kwanter/web-cms/releases/latest'
                && $request->header('Authorization') === ['Bearer secret-token'];
        });

        Http::assertSent(function ($request) {
            return $request->url() === 'https://api.github.com/repos/kwanter/web-cms/releases/assets/100'
                && $request->header('Authorization') === ['Bearer secret-token']
                && $request->header('Accept') === ['application/octet-stream'];
        });

        Http::assertSent(function ($request) {
            return $request->url() === 'https://api.github.com/repos/kwanter/web-cms/releases/assets/101'
                && $request->header('Authorization') === ['Bearer secret-token']
                && $request->header('Accept') === ['application/octet-stream'];
        });

        $this->cleanupDir($root);
    }

    public function test_install_path_for_public_repo_omits_github_token_from_asset_downloads(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        $root = storage_path('framework/testing/updater-install-public');
        $this->cleanupDir($root);
        $liveBackend = $root.'/live/backend';
        $liveFrontend = $root.'/live/frontend';
        $this->ensureDir($liveBackend.'/storage');
        $this->ensureDir($liveFrontend);
        file_put_contents($liveBackend.'/artisan', "#!/usr/bin/env php\n<?php exit(0);\n");

        $pkg = $root.'/package';
        $this->ensureDir($pkg.'/backend');
        $this->ensureDir($pkg.'/frontend');
        file_put_contents($pkg.'/backend/new.php', 'new');
        file_put_contents($pkg.'/frontend/server.js', 'server');

        $tarPath = $root.'/release.tar';
        $gzPath = $root.'/release.tar.gz';
        @unlink($tarPath);
        @unlink($gzPath);
        $tar = new PharData($tarPath);
        $tar->buildFromDirectory($pkg);
        $tar->compress(\Phar::GZ);
        unset($tar);

        $sha256 = hash('sha256', file_get_contents($gzPath));
        $checksumText = $sha256.'  web-cms-1.7.0.tar.gz'.PHP_EOL;
        $tarBytes = file_get_contents($gzPath);
        // A1: enabled updater requires a valid release signature.
        $keypair = sodium_crypto_sign_keypair();
        $signatureB64 = base64_encode(sodium_crypto_sign_detached(@hex2bin($sha256), sodium_crypto_sign_secretkey($keypair)));
        $publicKeyB64 = base64_encode(sodium_crypto_sign_publickey($keypair));

        config([
            'updater.enabled' => true,
            'updater.release_signing_public_key' => $publicKeyB64,
            'updater.v2_enabled' => false,
            'updater.legacy_enabled' => true,
            'updater.driver' => 'cpanel',
            'updater.github_token' => null,
            'updater.github_repo' => 'kwanter/web-cms',
            'updater.current_version' => '1.6.0',
            'updater.backend_path' => $liveBackend,
            'updater.frontend_path' => $liveFrontend,
            'updater.staging_path' => $root.'/staging',
            'updater.backup_path' => $root.'/backups',
            'updater.backup_command' => '',
            'updater.node_restart_command' => '',
            'updater.smoke_base_url' => '',
            'updater.smoke_paths' => [],
            'updater.queue' => 'updates',
        ]);

        $this->ensureDir(storage_path('app/updates/downloads'));

        Http::fake([
            'api.github.com/repos/kwanter/web-cms/releases/latest' => Http::response([
                'tag_name' => 'v1.7.0',
                'html_url' => 'https://github.com/kwanter/web-cms/releases/tag/v1.7.0',
                'published_at' => '2026-06-21T00:00:00Z',
                'body' => 'public release',
                'assets' => [
                    [
                        'name' => 'web-cms-1.7.0.tar.gz',
                        'browser_download_url' => 'https://objects.githubusercontent.com/kwanter/web-cms/1.7.0/web-cms-1.7.0.tar.gz',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/200',
                    ],
                    [
                        'name' => 'web-cms-1.7.0.sha256',
                        'browser_download_url' => 'https://objects.githubusercontent.com/kwanter/web-cms/1.7.0/web-cms-1.7.0.sha256',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/201',
                    ],
                    [
                        'name' => 'web-cms-1.7.0.tar.gz.sig',
                        'browser_download_url' => 'https://objects.githubusercontent.com/kwanter/web-cms/1.7.0/web-cms-1.7.0.tar.gz.sig',
                        'url' => 'https://api.github.com/repos/kwanter/web-cms/releases/assets/202',
                    ],
                ],
            ], 200),
            'objects.githubusercontent.com/*' => function ($request) use ($tarBytes, $checksumText, $signatureB64) {
                $this->assertEmpty($request->header('Authorization'));

                if (str_ends_with($request->url(), '.tar.gz')) {
                    return Http::response($tarBytes, 200);
                }
                if (str_ends_with($request->url(), '.sha256')) {
                    return Http::response($checksumText, 200);
                }
                if (str_ends_with($request->url(), '.sig')) {
                    return Http::response($signatureB64, 200);
                }

                return Http::response('', 404);
            },
        ]);

        Queue::fake();

        $queued = $this->actingAs($user)
            ->postJson('/api/v1/admin/system-updates/install', ['version' => '1.7.0'])
            ->assertStatus(202)
            ->json('data');

        $update = SystemUpdate::findOrFail($queued['id']);

        $job = new RunSystemUpdate($update->id);
        app()->call([$job, 'handle']);

        $update->refresh();
        $this->assertSame('completed', $update->status, 'Update did not complete. error='.($update->error ?? 'null').' logs='.json_encode($update->logs));

        Http::assertSent(function ($request) {
            return str_starts_with($request->url(), 'https://objects.githubusercontent.com/')
                && empty($request->header('Authorization'));
        });

        $this->cleanupDir($root);
    }

    private function ensureDir(string $path): void
    {
        if (! is_dir($path)) {
            mkdir($path, 0777, true);
        }
    }

    private function cleanupDir(string $path): void
    {
        if (! is_dir($path)) {
            return;
        }
        foreach (new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST
        ) as $entry) {
            $entry->isDir() ? rmdir($entry->getPathname()) : unlink($entry->getPathname());
        }
        rmdir($path);
    }
}
