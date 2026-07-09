<?php

namespace App\Services\Updater;

use App\Models\SystemUpdate;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class ReleaseInstaller
{
    /**
     * Whitelisted frontend restart commands. Keep empty by default for cPanel:
     * admins should restart the Node.js App from cPanel UI unless a safe argv
     * command is explicitly added here.
     *
     * Format: ['label' => ['cmd', 'arg1', 'arg2', ...]]
     */
    private const ALLOWED_NODE_RESTART_COMMANDS = [];

    public function install(SystemUpdate $update, string $artifactPath): void
    {
        if (! config('updater.enabled')) {
            throw new UpdaterException('Updater disabled. Set UPDATER_ENABLED=true.');
        }

        if (config('updater.driver') === 'cpanel') {
            $this->installForCpanel($update, $artifactPath);

            return;
        }

        $this->installForVps($update, $artifactPath);
    }

    protected function installForCpanel(SystemUpdate $update, string $artifactPath): void
    {
        $version = $update->version ?: 'unknown';
        $extract = rtrim((string) config('updater.staging_path'), '/')."/{$version}";
        $backendPath = rtrim((string) config('updater.backend_path'), '/');
        $frontendPath = rtrim((string) config('updater.frontend_path'), '/');
        $backupRoot = rtrim((string) config('updater.backup_path'), '/')."/{$update->id}";

        foreach ([$backendPath, $frontendPath] as $path) {
            if ($path === '' || ! is_dir($path)) {
                throw new UpdaterException("Configured update path does not exist: {$path}");
            }
        }

        File::deleteDirectory($extract);
        File::ensureDirectoryExists($extract);
        $this->run(['tar', '-xzf', $artifactPath, '-C', $extract], base_path(), $update);

        if (! is_dir("{$extract}/backend") || ! is_dir("{$extract}/frontend")) {
            throw new UpdaterException('Artifact must contain backend/ and frontend/ directories.');
        }

        $this->backupDirectory($backendPath, "{$backupRoot}/backend");
        $this->backupDirectory($frontendPath, "{$backupRoot}/frontend");

        $this->copyDirectoryForCpanel("{$extract}/backend", $backendPath, $this->cpanelBackendExclusions());
        $this->copyDirectoryForCpanel("{$extract}/frontend", $frontendPath, []);

        $artisan = "{$backendPath}/artisan";
        if (file_exists($artisan)) {
            $this->run(['php', $artisan, 'down'], $backendPath, $update, false);
            $this->run(['php', $artisan, 'migrate', '--force'], $backendPath, $update);
            $this->run(['php', $artisan, 'optimize:clear'], $backendPath, $update);
            $this->run(['php', $artisan, 'config:cache'], $backendPath, $update);
            $this->run(['php', $artisan, 'route:cache'], $backendPath, $update);
            $this->run(['php', $artisan, 'view:cache'], $backendPath, $update);
            $this->run(['php', $artisan, 'event:cache'], $backendPath, $update, false);
            // NOTE: storage:link is intentionally NOT called here. The cPanel
            // design uses PUBLIC_DISK_ROOT to serve media from a real directory
            // inside the document root. Symlinks are unsupported on the target
            // host; on hosts that DO allow symlinks, storage:link would create
            // one pointing at the wrong place and break media serving.
            $this->run(['php', $artisan, 'queue:restart'], $backendPath, $update, false);
            $this->run(['php', $artisan, 'up'], $backendPath, $update, false);
        }

        $restartCommand = trim((string) config('updater.node_restart_command', ''));
        $frontendRestartRequired = true;
        if ($restartCommand !== '') {
            $resolved = $this->resolveAllowedNodeRestartCommand($restartCommand);
            if ($resolved === null) {
                $update->appendLog('UPDATER_NODE_RESTART_COMMAND rejected: not in whitelist.');
                throw new UpdaterException('Configured node restart command is not in the security whitelist. Update ReleaseInstaller::ALLOWED_NODE_RESTART_COMMANDS to extend, or leave the env empty and restart the Node.js App from the host UI.');
            }
            $this->run($resolved, $frontendPath, $update);
            $frontendRestartRequired = false;
        }

        $manifest = $update->manifest ?? [];
        $manifest['frontend_restart_required'] = $frontendRestartRequired;
        $manifest['driver'] = 'cpanel';
        $update->forceFill(['backup_path' => $backupRoot, 'manifest' => $manifest])->save();
    }

    protected function installForVps(SystemUpdate $update, string $artifactPath): void
    {
        $version = $update->version;
        $base = rtrim((string) config('updater.base_path'), '/');
        $extract = storage_path("app/updates/extracted/{$version}");
        File::deleteDirectory($extract);
        File::ensureDirectoryExists($extract);
        $this->run(['tar', '-xzf', $artifactPath, '-C', $extract], base_path(), $update);
        foreach (['backend', 'frontend'] as $app) {
            if (! is_dir("{$extract}/{$app}")) {
                throw new UpdaterException("Artifact missing {$app}/ directory.");
            }
            File::ensureDirectoryExists("{$base}/{$app}/releases");
            File::deleteDirectory("{$base}/{$app}/releases/{$version}");
            File::copyDirectory("{$extract}/{$app}", "{$base}/{$app}/releases/{$version}");
        }
        $this->run(['ln', '-sfn', "{$base}/backend/releases/{$version}", "{$base}/backend/current"], base_path(), $update);
        $this->run(['ln', '-sfn', "{$base}/frontend/releases/{$version}", "{$base}/frontend/current"], base_path(), $update);
        $artisan = "{$base}/backend/current/artisan";
        if (file_exists($artisan)) {
            $this->run(['php', $artisan, 'migrate', '--force'], "{$base}/backend/current", $update);
            $this->run(['php', $artisan, 'optimize:clear'], "{$base}/backend/current", $update);
            $this->run(['php', $artisan, 'optimize'], "{$base}/backend/current", $update);
            $this->run(['php', $artisan, 'queue:restart'], "{$base}/backend/current", $update);
        }
        $service = (string) config('updater.frontend_service');
        if ($service !== '') {
            $this->run(['systemctl', 'restart', $service], base_path(), $update);
        }
    }

    protected function copyDirectoryForCpanel(string $from, string $to, array $exclude): void
    {
        $exclude = array_map(fn (string $path): string => trim($path, '/'), $exclude);
        foreach (File::allFiles($from) as $file) {
            $relative = str_replace('\\', '/', $file->getRelativePathname());
            foreach ($exclude as $blocked) {
                if ($relative === $blocked || str_starts_with($relative, $blocked.'/')) {
                    continue 2;
                }
            }
            File::ensureDirectoryExists(dirname("{$to}/{$relative}"));
            File::copy($file->getPathname(), "{$to}/{$relative}");
        }
    }

    /**
     * Backend file-exclusion list for the cPanel copy step.
     *
     * Layout detection: in the public_html-all-in layout the backend lives at
     * `public_html/src/`. The `storage/` and `public/storage/` subtrees are
     * already covered by `src/storage/` (runtime) and the OUTSIDE-OF-SRC
     * `public_html/storage/` directory (PUBLIC_DISK_ROOT). The latter is not
     * part of the backend source tree, so it can never be an exclusion target
     * — excluding it would be a no-op.
     *
     * In the split-domain layout, `public/storage/` IS the public disk root
     * inside the backend source tree and must be excluded to preserve user
     * uploads.
     */
    protected function cpanelBackendExclusions(): array
    {
        $exclusions = ['.env', 'storage'];

        $backendPath = (string) config('updater.backend_path', base_path());
        $parent = dirname($backendPath);
        $parentIndex = "{$parent}/index.php";
        if (is_file($parentIndex) && str_contains((string) file_get_contents($parentIndex), 'src/vendor/autoload.php')) {
            // public_html-all-in layout: backend lives in src/. The web root
            // has its own `storage/` outside of src/ — nothing inside the
            // backend tree maps to it, so no extra exclusion is needed.
            return $exclusions;
        }

        $exclusions[] = 'public/storage';

        return $exclusions;
    }

    protected function backupDirectory(string $from, string $to): void
    {
        File::deleteDirectory($to);
        File::ensureDirectoryExists(dirname($to));
        if (is_dir($from)) {
            File::copyDirectory($from, $to);
        }
    }

    protected function run(array $cmd, string $cwd, SystemUpdate $update, bool $mustSucceed = true): void
    {
        $process = new Process($cmd, $cwd, null, null, (int) config('updater.process_timeout', 600));
        $process->run();
        $update->appendLog('process: '.implode(' ', $cmd), ['out' => $process->getOutput(), 'err' => $process->getErrorOutput(), 'code' => $process->getExitCode()]);
        if ($mustSucceed && ! $process->isSuccessful()) {
            throw new UpdaterException('Process failed: '.implode(' ', $cmd));
        }
    }

    protected function resolveAllowedNodeRestartCommand(string $rawCommand): ?array
    {
        $rawCommand = trim($rawCommand);
        if ($rawCommand === '') {
            return null;
        }

        foreach (self::ALLOWED_NODE_RESTART_COMMANDS as $argv) {
            $expected = implode(' ', $argv);
            if (hash_equals($expected, $rawCommand)) {
                return $argv;
            }
        }

        return null;
    }
}
