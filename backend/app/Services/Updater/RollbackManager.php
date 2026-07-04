<?php

namespace App\Services\Updater;

use App\Models\SystemUpdate;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class RollbackManager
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
        if (config('updater.driver') === 'cpanel') {
            $this->rollbackForCpanel($version);

            return;
        }

        $this->rollbackForVps($version);
    }

    protected function rollbackForVps(?string $version): void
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
    }

    /**
     * Best-effort in-place restore for cPanel deployments. Unlike the VPS
     * symlink layout, cPanel has no atomic current/ pointer — rollback restores
     * the live backend/frontend directories from the pre-install backup
     * captured by ReleaseInstaller::installForCpanel.
     *
     * Target resolution is row-based, not version-string-based: cPanel backups
     * are tied to a specific SystemUpdate row through backup_path, including
     * failed rows after files were already copied.
     *
     * Explicit-version behavior: the newest matching row with a usable backup
     * is selected (stable when multiple rows share a version). Pass null to
     * pick the newest usable backup row overall — covers rollback after a
     * failed install.
     */
    protected function rollbackForCpanel(?string $version): void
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

        // Restore backend first, then frontend. A partway failure leaves live
        // directories in a mixed state and is reported as an UpdaterException
        // identifying the app/path that failed. A rollback must not be treated
        // as complete unless both restores finish.
        $this->restoreCpanelBackup("{$backupRoot}/backend", $backendPath, self::CPANEL_BACKEND_EXCLUSIONS, 'backend', $target);
        $this->restoreCpanelBackup("{$backupRoot}/frontend", $frontendPath, [], 'frontend', $target);

        $this->finalizeCpanelRollback($backendPath, $target);
    }

    /**
     * Best-effort cache/maintenance recovery after the cPanel restore, mirroring
     * the tail of ReleaseInstaller::installForCpanel. The restore is the
     * critical step; these calls recover from a possible `artisan down` left by
     * a failed install and drop caches compiled against the rolled-back-from
     * code. Both are non-fatal — a successful restore must not be reported as
     * failed because a cache clear could not run.
     */
    protected function finalizeCpanelRollback(string $backendPath, SystemUpdate $target): void
    {
        $artisan = "{$backendPath}/artisan";
        if (! file_exists($artisan)) {
            return;
        }

        $this->runCpanelArtisan($artisan, $backendPath, ['optimize:clear'], $target);
        $this->runCpanelArtisan($artisan, $backendPath, ['up'], $target);
    }

    /**
     * Run one artisan command during cPanel rollback. Always non-fatal: logs
     * the result on the SystemUpdate row and returns. A restore that succeeded
     * must not flip to failed because a best-effort cache clear or `up` failed.
     */
    protected function runCpanelArtisan(string $artisan, string $cwd, array $command, SystemUpdate $target): void
    {
        $cmd = array_merge(['php', $artisan], $command);
        $process = (new Process($cmd, $cwd))->run();

        $target->appendLog('cPanel rollback process: '.implode(' ', $cmd), [
            'out' => $process->getOutput(),
            'err' => $process->getErrorOutput(),
            'code' => $process->getExitCode(),
        ]);
    }

    protected function resolveCpanelTarget(?string $version): SystemUpdate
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

    protected function cpanelBackupIsUsable(SystemUpdate $row): bool
    {
        $backupRoot = rtrim((string) $row->backup_path, '/');

        if ($backupRoot === '') {
            return false;
        }

        return is_dir("{$backupRoot}/backend") && is_dir("{$backupRoot}/frontend");
    }

    /**
     * Restore one live directory from its pre-install backup. Excluded relative
     * paths (backend `.env`, `storage`, `public/storage`) are preserved in
     * place rather than overwritten from the backup, matching the install-time
     * exclusions in ReleaseInstaller::copyDirectoryForCpanel.
     */
    protected function restoreCpanelBackup(string $backupDir, string $liveDir, array $exclude, string $app, SystemUpdate $target): void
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
