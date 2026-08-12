<?php

namespace App\Services\Updater;

use App\Models\SystemUpdate;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

/**
 * Final public rollback entry point. Always obtains the single configured
 * shared legacy mutation lock; there is no process-local depth/reentrancy
 * bypass and no separately configurable lock name that can diverge from v2.
 */
final class RollbackManager
{
    /**
     * Statuses that may have left files on disk after a cPanel install copy,
     * and are therefore valid rollback targets when a usable backup exists.
     *
     * - completed: a successful install an admin wants to undo.
     * - failed / smoke_testing: install copied files before failing; rollback
     *   must restore from THIS row's backup, not a prior completed row.
     */
    private const CPANEL_ROLLBACK_STATUSES = ['completed', 'failed', 'smoke_testing'];

    /**
     * Live backend paths preserved across a cPanel rollback, matching the
     * install-time exclusions in ReleaseInstaller::copyDirectoryForCpanel.
     */
    private const CPANEL_BACKEND_EXCLUSIONS = ['.env', 'storage', 'public/storage'];

    public function rollback(?string $version = null): void
    {
        // Legacy (V1) retirement gate — mirrors ReleaseInstaller. V2 rollbacks
        // run through RollbackPhase, not this class.
        if (config('updater.v2_enabled') || ! config('updater.legacy_enabled', true)) {
            throw new UpdaterException(
                'Legacy in-place rollback is retired. Use the v2 cutover rollback, or set UPDATER_LEGACY_ENABLED=true to re-enable the legacy path.',
            );
        }

        $this->withMutationLock(function () use ($version): void {
            if (config('updater.driver') === 'cpanel') {
                $this->rollbackForCpanel($version);

                return;
            }

            $this->rollbackForVps($version);
        });
    }

    /**
     * Acquire the single shared legacy mutation lock. The name is the same one
     * v2 and ReleaseInstaller honor; there is no process-local reentrancy and
     * no depth bypass.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     *
     * @throws UpdaterException When the lock cannot be acquired.
     */
    private function withMutationLock(callable $callback): mixed
    {
        $name = (string) config('updater.mutation_lock', 'system-update');
        $lease = (int) config('updater.mutation_lock_lease_seconds', 1800);
        $lock = Cache::lock($name, $lease);

        try {
            if (! $lock->get()) {
                throw new UpdaterException('Another update or rollback is already running.');
            }
        } catch (LockTimeoutException $e) {
            throw new UpdaterException('Another update or rollback is already running.', 0, $e);
        }

        try {
            return $callback();
        } finally {
            $lock->release();
        }
    }

    private function rollbackForVps(?string $version): void
    {
        $target = $version ?: SystemUpdate::query()->where('status', 'completed')->latest('id')->skip(1)->value('version');
        if (! $target) {
            throw new UpdaterException('No rollback target found.');
        }
        $base = rtrim((string) config('updater.base_path'), '/');
        foreach (['backend', 'frontend'] as $app) {
            $release = "{$base}/{$app}/releases/{$target}";
            if (! is_dir($release)) {
                throw new UpdaterException("Rollback release missing: {$release}");
            }
            (new Process(['ln', '-sfn', $release, "{$base}/{$app}/current"]))->mustRun();
        }
        $service = (string) config('updater.frontend_service');
        if ($service !== '') {
            (new Process(['systemctl', 'restart', $service]))->mustRun();
        }

        // AUD-30: if the failed release migrated the DB, revert those batches.
        $row = SystemUpdate::query()
            ->where('version', $target)
            ->whereNotNull('backup_path')
            ->latest('id')
            ->first();
        if ($row !== null) {
            $this->rollbackDatabaseIfNeeded("{$base}/backend/current", $row);
        }
    }

    /**
     * Best-effort in-place restore for cPanel deployments. Unlike the VPS
     * symlink layout, cPanel has no atomic current/ pointer — rollback restores
     * the live backend/frontend directories from the pre-install backup
     * captured by ReleaseInstaller.
     */
    private function rollbackForCpanel(?string $version): void
    {
        $target = $this->resolveCpanelTarget($version);

        $backendPath = rtrim((string) config('updater.backend_path'), '/');
        $frontendPath = rtrim((string) config('updater.frontend_path'), '/');

        foreach (['backend' => $backendPath, 'frontend' => $frontendPath] as $app => $livePath) {
            if ($livePath === '' || ! is_dir($livePath)) {
                $target->appendLog("cPanel rollback aborted: live {$app} path missing.", ['path' => $livePath]);
                throw new UpdaterException("Configured live {$app} path does not exist: {$livePath}");
            }
        }

        $backupRoot = rtrim((string) $target->backup_path, '/');

        $this->restoreCpanelBackup("{$backupRoot}/backend", $backendPath, self::CPANEL_BACKEND_EXCLUSIONS, 'backend', $target);
        $this->restoreCpanelBackup("{$backupRoot}/frontend", $frontendPath, [], 'frontend', $target);

        $this->finalizeCpanelRollback($backendPath, $target);
    }

    private function finalizeCpanelRollback(string $backendPath, SystemUpdate $target): void
    {
        $artisan = "{$backendPath}/artisan";
        if (! file_exists($artisan)) {
            return;
        }

        $this->runCpanelArtisan($artisan, $backendPath, ['optimize:clear'], $target);
        $this->runCpanelArtisan($artisan, $backendPath, ['up'], $target);

        // AUD-30: revert migrations the failed release applied (pre-install
        // batch was captured at backup time).
        $this->rollbackDatabaseIfNeeded($backendPath, $target);
    }

    /**
     * AUD-30: when the install captured a pre-install migration batch, roll the
     * database back by exactly the batches that were added since. Files are
     * restored before this runs, so old code + old schema stay consistent.
     */
    private function rollbackDatabaseIfNeeded(string $backendPath, SystemUpdate $target): void
    {
        $batchFile = rtrim((string) $target->backup_path, '/').'/preinstall_batch.txt';

        if (! is_file($batchFile)) {
            return;
        }

        $captured = (int) trim((string) file_get_contents($batchFile));

        try {
            $current = (int) DB::table('migrations')->max('batch');
        } catch (\Throwable) {
            return;
        }

        $steps = $current - $captured;
        if ($steps <= 0) {
            return;
        }

        $artisan = "{$backendPath}/artisan";
        if (! file_exists($artisan)) {
            return;
        }

        $cmd = ['php', $artisan, 'migrate:rollback', "--step={$steps}", '--force'];
        $process = new Process($cmd, $backendPath);
        $process->run();

        $target->appendLog('DB rollback: '.implode(' ', $cmd), [
            'out' => $process->getOutput(),
            'err' => $process->getErrorOutput(),
            'code' => $process->getExitCode(),
        ]);
    }

    /**
     * @param  array<int, string>  $command
     */
    private function runCpanelArtisan(string $artisan, string $cwd, array $command, SystemUpdate $target): void
    {
        $cmd = array_merge(['php', $artisan], $command);
        $process = new Process($cmd, $cwd);
        $process->run();

        $target->appendLog('cPanel rollback process: '.implode(' ', $cmd), [
            'out' => $process->getOutput(),
            'err' => $process->getErrorOutput(),
            'code' => $process->getExitCode(),
        ]);
    }

    private function resolveCpanelTarget(?string $version): SystemUpdate
    {
        $query = SystemUpdate::query()
            ->whereIn('status', self::CPANEL_ROLLBACK_STATUSES)
            ->whereNotNull('backup_path')
            ->latest('id');

        if ($version !== null && $version !== '') {
            $query->where('version', $version);
        }

        foreach ($query->get() as $row) {
            if ($this->cpanelBackupIsUsable($row)) {
                return $row;
            }
        }

        throw new UpdaterException(
            $version
                ? "No cPanel rollback target found for version {$version} with a usable backup."
                : 'No cPanel rollback target found with a usable backup.'
        );
    }

    private function cpanelBackupIsUsable(SystemUpdate $row): bool
    {
        $backupRoot = rtrim((string) $row->backup_path, '/');

        if ($backupRoot === '') {
            return false;
        }

        return is_dir("{$backupRoot}/backend") && is_dir("{$backupRoot}/frontend");
    }

    /**
     * @param  array<int, string>  $exclude
     */
    private function restoreCpanelBackup(string $backupDir, string $liveDir, array $exclude, string $app, SystemUpdate $target): void
    {
        if (! is_dir($backupDir)) {
            $target->appendLog("cPanel rollback aborted: {$app} backup missing.", ['path' => $backupDir]);
            throw new UpdaterException("cPanel rollback {$app} backup missing: {$backupDir}");
        }

        $exclude = array_map(fn (string $path): string => trim($path, '/'), $exclude);

        try {
            foreach (File::allFiles($backupDir) as $file) {
                $relative = str_replace('\\', '/', $file->getRelativePathname());
                foreach ($exclude as $blocked) {
                    if ($relative === $blocked || str_starts_with($relative, $blocked.'/')) {
                        continue 2;
                    }
                }

                $destination = "{$liveDir}/{$relative}";
                File::ensureDirectoryExists(dirname($destination));
                File::copy($file->getPathname(), $destination);
            }
        } catch (\Throwable $e) {
            $target->appendLog("cPanel rollback failed restoring {$app}.", ['error' => $e->getMessage(), 'backup' => $backupDir, 'live' => $liveDir]);
            throw new UpdaterException("cPanel rollback failed restoring {$app} from {$backupDir} to {$liveDir}: {$e->getMessage()}");
        }

        $target->appendLog("cPanel rollback restored {$app}.", ['backup' => $backupDir, 'live' => $liveDir]);
    }
}
