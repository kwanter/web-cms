<?php

namespace App\Services\Updater;

use App\Models\SystemUpdate;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class BackupManager
{
    /**
     * Whitelisted backup commands. Any UPDATER_BACKUP_COMMAND outside this list
     * is rejected to prevent arbitrary shell execution if the env is compromised.
     *
     * Format: ['label' => ['cmd', 'arg1', 'arg2', ...]]
     * The label is matched against the full command string in env.
     */
    private const ALLOWED_BACKUP_COMMANDS = [
        'database:backup' => ['php', 'artisan', 'database:backup'],
    ];

    public function create(SystemUpdate $update): string
    {
        $path = storage_path('app/updates/backups/'.$update->id.'-'.now()->format('YmdHis'));
        File::ensureDirectoryExists($path);

        $rawCommand = (string) config('updater.backup_command');
        $resolved = $this->resolveAllowedCommand($rawCommand);

        if ($resolved === null) {
            if ($rawCommand === '') {
                // AUD-30: in production a filesystem marker is never an
                // acceptable backup — the DB must be dumpable for rollback.
                if (app()->environment('production')) {
                    throw new UpdaterException('UPDATER_BACKUP_COMMAND is required in production (no DB backup = no install).');
                }

                file_put_contents($path.'/README.txt', 'Configure UPDATER_BACKUP_COMMAND for DB backups in production.'.PHP_EOL);
                $update->appendLog('No UPDATER_BACKUP_COMMAND set; created filesystem marker only.');
            } else {
                $update->appendLog('UPDATER_BACKUP_COMMAND rejected: not in whitelist.');
                throw new UpdaterException('Configured backup command is not in the security whitelist. Update BackupManager::ALLOWED_BACKUP_COMMANDS to extend.');
            }
        } else {
            $process = new Process($resolved, base_path(), null, null, (int) config('updater.process_timeout', 600));
            $process->run();
            if (! $process->isSuccessful()) {
                throw new UpdaterException('Backup command failed: '.$process->getErrorOutput());
            }
            $update->appendLog('Backup command completed.');

            // AUD-30: record the pre-install migration batch so rollback can
            // revert exactly the migrations the failed release applied.
            $batch = (int) DB::table('migrations')->max('batch');
            file_put_contents($path.'/preinstall_batch.txt', (string) $batch);
        }

        return $path;
    }

    /**
     * Map the env-provided command string to a whitelisted argv array.
     * Returns null when the command is empty or not whitelisted.
     *
     * @return array<int, string>|null
     */
    private function resolveAllowedCommand(string $rawCommand): ?array
    {
        $rawCommand = trim($rawCommand);
        if ($rawCommand === '') {
            return null;
        }

        foreach (self::ALLOWED_BACKUP_COMMANDS as $argv) {
            $expected = implode(' ', $argv);
            if (hash_equals($expected, $rawCommand)) {
                return $argv;
            }
        }

        return null;
    }
}
