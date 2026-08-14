<?php

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use App\Services\Updater\RollbackManager;
use App\Services\Updater\UpdaterException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class RollbackCpanelDriverTest extends TestCase
{
    use RefreshDatabase;

    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = storage_path('framework/testing/updater-rollback-cpanel');
        File::deleteDirectory($this->root);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);
        parent::tearDown();
    }

    /**
     * Build a backup at {backup_path}/{backend,frontend} matching the layout
     * ReleaseInstaller::installForCpanel writes, and return the owning row.
     */
    private function seedBackup(SystemUpdate $update, string $label, bool $usable = true): SystemUpdate
    {
        $backupRoot = rtrim((string) $update->backup_path, '/');

        if ($usable) {
            File::ensureDirectoryExists($backupRoot.'/backend');
            File::ensureDirectoryExists($backupRoot.'/frontend');
            file_put_contents($backupRoot.'/backend/app.php', 'OLD-APP-'.$label);
            file_put_contents($backupRoot.'/backend/.env', 'BACKED-UP-ENV=1');
            file_put_contents($backupRoot.'/frontend/server.js', 'OLD-FE-'.$label);
        }

        return $update;
    }

    private function makeRow(string $label, ?string $version, string $status): SystemUpdate
    {
        return SystemUpdate::create([
            'version' => $version,
            'status' => $status,
            'channel' => 'stable',
            'backup_path' => $this->root."/backups/{$label}",
        ]);
    }

    private function configForCpanel(): void
    {
        config([
            'updater.enabled' => true,
            'updater.v2_enabled' => false,
            'updater.legacy_enabled' => true,
            'updater.driver' => 'cpanel',
            'updater.backend_path' => $this->root.'/live/backend',
            'updater.frontend_path' => $this->root.'/live/frontend',
            'updater.backup_path' => $this->root.'/backups',
        ]);

        File::ensureDirectoryExists($this->root.'/live/backend/storage');
        File::ensureDirectoryExists($this->root.'/live/frontend');
    }

    public function test_no_version_rollback_after_failed_install_restores_from_that_failed_rows_backup(): void
    {
        $this->configForCpanel();

        // An older completed row exists — rollback must NOT restore from it
        // when a newer failed row carries its own backup.
        $older = $this->seedBackup($this->makeRow('older', '1.0.0', 'completed'), 'older');
        $failed = $this->seedBackup($this->makeRow('failed', '1.1.0', 'failed'), 'failed');

        // Simulate the bad post-install state on disk.
        file_put_contents($this->root.'/live/backend/app.php', 'BAD-NEW');
        file_put_contents($this->root.'/live/backend/.env', 'LIVE-ENV=keep-me');
        file_put_contents($this->root.'/live/backend/storage/keep.txt', 'live-keep');
        file_put_contents($this->root.'/live/frontend/server.js', 'BAD-FE');

        app(RollbackManager::class)->rollback(null);

        // Restored from the FAILED row, not the older completed row.
        $this->assertSame('OLD-APP-failed', file_get_contents($this->root.'/live/backend/app.php'));
        $this->assertSame('OLD-FE-failed', file_get_contents($this->root.'/live/frontend/server.js'));

        // Excluded live state is preserved, not overwritten by the backup copy.
        $this->assertSame('LIVE-ENV=keep-me', file_get_contents($this->root.'/live/backend/.env'));
        $this->assertSame('live-keep', file_get_contents($this->root.'/live/backend/storage/keep.txt'));

        // Older completed row's backup was never touched.
        $this->assertSame('OLD-APP-older', file_get_contents(rtrim((string) $older->backup_path, '/').'/backend/app.php'));
    }

    public function test_explicit_version_rollback_picks_newest_matching_usable_row(): void
    {
        $this->configForCpanel();

        $first = $this->seedBackup($this->makeRow('first', '2.0.0', 'completed'), 'first');
        $second = $this->seedBackup($this->makeRow('second', '2.0.0', 'completed'), 'second'); // same version, newer id

        file_put_contents($this->root.'/live/backend/app.php', 'BAD');
        file_put_contents($this->root.'/live/frontend/server.js', 'BAD');

        app(RollbackManager::class)->rollback('2.0.0');

        // Newest matching row wins (stable selection rule).
        $this->assertSame('OLD-APP-second', file_get_contents($this->root.'/live/backend/app.php'));
        $this->assertSame('OLD-FE-second', file_get_contents($this->root.'/live/frontend/server.js'));
        $this->assertSame('OLD-APP-first', file_get_contents(rtrim((string) $first->backup_path, '/').'/backend/app.php'));
    }

    public function test_missing_backup_path_throws_updater_exception(): void
    {
        $this->configForCpanel();

        // Row claims a backup_path but the directories were never written.
        $this->seedBackup($this->makeRow('ghost', '3.0.0', 'failed'), 'ghost', usable: false);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessageMatches('/No cPanel rollback target/');

        app(RollbackManager::class)->rollback(null);
    }

    public function test_live_backend_path_missing_throws_before_mutating(): void
    {
        $this->seedBackup($this->makeRow('good', '4.0.0', 'completed'), 'good');

        config([
            'updater.enabled' => true,
            'updater.v2_enabled' => false,
            'updater.legacy_enabled' => true,
            'updater.driver' => 'cpanel',
            'updater.backend_path' => $this->root.'/does/not/exist/backend',
            'updater.frontend_path' => $this->root.'/live/frontend',
            'updater.backup_path' => $this->root.'/backups',
        ]);
        File::ensureDirectoryExists($this->root.'/live/frontend');

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessageMatches('/live backend path does not exist/');

        app(RollbackManager::class)->rollback(null);
    }

    public function test_partial_restore_failure_reports_app_and_path_and_leaves_unfinished(): void
    {
        $this->configForCpanel();

        $target = $this->seedBackup($this->makeRow('partial', '5.0.0', 'completed'), 'partial');

        // Both live dirs pass the is_dir() pre-check. The frontend restore
        // fails mid-copy because a backed-up nested file needs a parent
        // directory (assets/) that collides with a pre-existing regular file
        // at live/frontend/assets — File::ensureDirectoryExists throws there.
        // This coupling to Laravel's filesystem helper is deliberate: if a
        // future framework version makes ensureDirectoryExists no-op on a
        // conflicting file, this test stops exercising the failure path and
        // must be reworked to trigger the exception another way.
        File::ensureDirectoryExists($this->root.'/backups/partial/frontend/assets');
        file_put_contents($this->root.'/backups/partial/frontend/assets/app.js', 'nested');
        file_put_contents($this->root.'/live/frontend/assets', 'blocks-subdir');

        file_put_contents($this->root.'/live/backend/app.php', 'BAD');

        try {
            app(RollbackManager::class)->rollback(null);
            $this->fail('Expected UpdaterException for partial restore.');
        } catch (UpdaterException $e) {
            $this->assertStringContainsString('frontend', $e->getMessage());
            $this->assertStringContainsString($this->root.'/live/frontend', $e->getMessage());
        }

        // Backend WAS restored before frontend failed — partial state is real
        // and documented. The point of the test is that the failure surfaces,
        // not that the manager silently completes.
        $this->assertSame('OLD-APP-partial', file_get_contents($this->root.'/live/backend/app.php'));

        // Clear the blocker so tearDown can remove the live tree.
        if (is_file($this->root.'/live/frontend/assets')) {
            unlink($this->root.'/live/frontend/assets');
        }
    }
}
