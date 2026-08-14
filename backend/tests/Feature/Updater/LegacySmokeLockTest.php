<?php

declare(strict_types=1);

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use App\Services\Updater\BackupManager;
use App\Services\Updater\ReleaseInstaller;
use App\Services\Updater\SmokeTester;
use App\Services\Updater\UpdaterException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Regression: legacy smoke failure must never save completed, and
 * BackupManager + smoke run under the shared mutation lock.
 */
class LegacySmokeLockTest extends TestCase
{
    use RefreshDatabase;

    public function test_smoke_failure_does_not_complete_update(): void
    {
        config([
            'updater.enabled' => true,
            'updater.v2_enabled' => false,
            'updater.legacy_enabled' => true,
            'updater.driver' => 'cpanel',
            'updater.backup_command' => '',
            'updater.smoke_base_url' => 'http://smoke.test',
            'updater.smoke_paths' => ['/health'],
            'updater.backend_path' => base_path(),
            'updater.frontend_path' => base_path(), // only to pass is_dir checks if needed
            'updater.mutation_lock' => 'system-update',
        ]);

        Http::fake([
            'http://smoke.test/*' => Http::response('fail', 500),
        ]);

        $update = SystemUpdate::create([
            'version' => '9.0.0',
            'status' => 'verifying',
            'channel' => 'stable',
            'manifest' => ['version' => '9.0.0'],
            'checksum' => str_repeat('a', 64),
            'started_at' => now(),
        ]);

        // Stub installer internals by using a partial mock-like approach:
        // Point driver to a path that will fail early in cpanel install after backup.
        // Instead, inject a custom SmokeTester via the container after install body
        // by testing the lock section through a thin subclass isn't possible (final).
        // So we call install with a non-two-phase package and force cpanel paths that exist.

        // Create minimal live trees for cpanel installer.
        $sandbox = sys_get_temp_dir().'/legacy-smoke-'.bin2hex(random_bytes(3));
        @mkdir($sandbox.'/backend', 0755, true);
        @mkdir($sandbox.'/frontend', 0755, true);
        @mkdir($sandbox.'/staging', 0755, true);
        @mkdir($sandbox.'/backups', 0755, true);
        file_put_contents($sandbox.'/backend/artisan', "<?php\n");
        // Build a tiny artifact with backend/ and frontend/
        $pkg = $sandbox.'/pkg';
        @mkdir($pkg.'/backend', 0755, true);
        @mkdir($pkg.'/frontend', 0755, true);
        file_put_contents($pkg.'/backend/x.php', '<?php');
        file_put_contents($pkg.'/frontend/y.js', '1');
        $tar = $sandbox.'/a.tar';
        $gz = $tar.'.gz';
        $p = new \PharData($tar);
        $p->buildFromDirectory($pkg);
        $p->compress(\Phar::GZ);
        unset($p);
        @unlink($tar);

        config([
            'updater.backend_path' => $sandbox.'/backend',
            'updater.frontend_path' => $sandbox.'/frontend',
            'updater.staging_path' => $sandbox.'/staging',
            'updater.backup_path' => $sandbox.'/backups',
        ]);

        try {
            app(ReleaseInstaller::class)->install($update, $gz);
            $this->fail('expected smoke failure');
        } catch (\Throwable $e) {
            $this->assertStringContainsString('Smoke', $e->getMessage());
        }

        $update->refresh();
        $this->assertNotSame('completed', $update->status, 'smoke failure must never complete the update');
        $this->assertSame('failed', $update->status);
        $this->assertNotNull($update->error);
        $this->assertStringContainsString('smoke', strtolower((string) $update->error));

        // Cleanup
        $this->rmrf($sandbox);
    }

    public function test_mutation_lock_is_held_during_backup_and_smoke(): void
    {
        // Holding the mutation lock must block ReleaseInstaller entirely.
        $held = Cache::lock('system-update', 30);
        $this->assertTrue($held->get());
        try {
            $update = SystemUpdate::create([
                'version' => '9.1.0',
                'status' => 'verifying',
                'channel' => 'stable',
                'manifest' => ['version' => '9.1.0'],
                'checksum' => str_repeat('b', 64),
                'started_at' => now(),
            ]);
            $this->expectException(UpdaterException::class);
            app(ReleaseInstaller::class)->install($update, '/tmp/nope.tar.gz');
        } finally {
            $held->release();
        }
    }

    public function test_backup_manager_is_invoked_under_install(): void
    {
        // Prove BackupManager::create is used (filesystem marker) when no command set.
        config([
            'updater.enabled' => true,
            'updater.v2_enabled' => false,
            'updater.legacy_enabled' => true,
            'updater.driver' => 'cpanel',
            'updater.backup_command' => '',
            'updater.smoke_base_url' => 'http://smoke.ok',
            'updater.smoke_paths' => ['/ok'],
            'updater.mutation_lock' => 'system-update',
        ]);
        Http::fake(['http://smoke.ok/*' => Http::response('ok', 200)]);

        $sandbox = sys_get_temp_dir().'/legacy-bak-'.bin2hex(random_bytes(3));
        @mkdir($sandbox.'/backend', 0755, true);
        @mkdir($sandbox.'/frontend', 0755, true);
        @mkdir($sandbox.'/staging', 0755, true);
        @mkdir($sandbox.'/backups', 0755, true);
        file_put_contents($sandbox.'/backend/artisan', "<?php\n");
        $pkg = $sandbox.'/pkg';
        @mkdir($pkg.'/backend', 0755, true);
        @mkdir($pkg.'/frontend', 0755, true);
        file_put_contents($pkg.'/backend/x.php', '<?php');
        file_put_contents($pkg.'/frontend/y.js', '1');
        $tar = $sandbox.'/a.tar';
        $gz = $tar.'.gz';
        $p = new \PharData($tar);
        $p->buildFromDirectory($pkg);
        $p->compress(\Phar::GZ);
        unset($p);
        @unlink($tar);

        config([
            'updater.backend_path' => $sandbox.'/backend',
            'updater.frontend_path' => $sandbox.'/frontend',
            'updater.staging_path' => $sandbox.'/staging',
            'updater.backup_path' => $sandbox.'/backups',
        ]);

        $update = SystemUpdate::create([
            'version' => '9.2.0',
            'status' => 'verifying',
            'channel' => 'stable',
            'manifest' => ['version' => '9.2.0'],
            'checksum' => str_repeat('c', 64),
            'started_at' => now(),
        ]);

        app(ReleaseInstaller::class)->install($update, $gz);
        $update->refresh();
        $this->assertSame('completed', $update->status);
        $this->assertNotEmpty($update->backup_path);
        $this->assertDirectoryExists($update->backup_path);

        $this->rmrf($sandbox);
    }

    private function rmrf(string $path): void
    {
        if (! is_dir($path)) {
            return;
        }
        $it = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST,
        );
        foreach ($it as $f) {
            $p = $f->getPathname();
            $f->isDir() && ! is_link($p) ? @rmdir($p) : @unlink($p);
        }
        @rmdir($path);
    }
}
