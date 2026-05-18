<?php

namespace App\Services\Updater;

use App\Models\SystemUpdate;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class BackupManager
{
    public function create(SystemUpdate $update): string
    {
        $path = storage_path('app/updates/backups/'.$update->id.'-'.now()->format('YmdHis'));
        File::ensureDirectoryExists($path);
        if ($cmd = config('updater.backup_command')) {
            $process = Process::fromShellCommandline($cmd, base_path(), null, null, (int) config('updater.process_timeout', 600));
            $process->run();
            if (! $process->isSuccessful()) {
                throw new UpdaterException('Backup command failed: '.$process->getErrorOutput());
            }
            $update->appendLog('Backup command completed.');
        } else {
            file_put_contents($path.'/README.txt', 'Configure UPDATER_BACKUP_COMMAND for DB backups in production.'.PHP_EOL);
            $update->appendLog('No UPDATER_BACKUP_COMMAND set; created filesystem marker only.');
        }

        return $path;
    }
}
