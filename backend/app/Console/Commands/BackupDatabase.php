<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class BackupDatabase extends Command
{
    protected $signature = 'database:backup';

    protected $description = 'Create a real database backup with retention handling for SQLite or MySQL.';

    public function handle(): int
    {
        $backupDirectory = storage_path('app/backups');

        if (! File::isDirectory($backupDirectory)) {
            File::makeDirectory($backupDirectory, recursive: true);
        }

        $connection = config('database.default');
        $timestamp = now()->format('Ymd-His');

        try {
            $target = match ($connection) {
                'sqlite' => $this->backupSqlite($backupDirectory, $timestamp),
                'mysql' => $this->backupMysql($backupDirectory, $timestamp),
                default => throw new \RuntimeException("Unsupported database driver [{$connection}] for automated backup."),
            };

            $this->pruneOldBackups($backupDirectory);
            $this->copyOffHost($target);
            $this->writeLastRun('success', $target);
            $this->info("Backup created at [{$target}].");

            return self::SUCCESS;
        } catch (\Throwable $exception) {
            $this->writeLastRun('failure');
            $this->error($exception->getMessage());

            return self::FAILURE;
        }
    }

    /**
     * Status marker read by IntegrationHealthWidget. Written on success AND
     * failure so a silently-dead cron is distinguishable from a failed run.
     */
    protected function writeLastRun(string $status, ?string $path = null): void
    {
        File::put($this->lastRunPath(), (string) json_encode(array_filter([
            'status' => $status,
            'finished_at' => now()->toIso8601String(),
            'path' => $path,
        ])));
    }

    public static function lastRunPath(): string
    {
        return storage_path('app/backups/last-run.json');
    }

    protected function backupSqlite(string $backupDirectory, string $timestamp): string
    {
        $sourceDatabase = config('database.connections.sqlite.database');

        if (! $sourceDatabase || ! File::exists($sourceDatabase)) {
            throw new \RuntimeException('SQLite database file not found for backup.');
        }

        $target = $backupDirectory."/database-{$timestamp}.sqlite";
        File::copy($sourceDatabase, $target);
        @chmod($target, 0600); // AUD-33: backups hold prod data — private by default

        return $target;
    }

    protected function backupMysql(string $backupDirectory, string $timestamp): string
    {
        $connection = config('database.connections.mysql');
        $database = $connection['database'] ?? null;
        $username = $connection['username'] ?? null;

        if (! $database || ! $username) {
            throw new \RuntimeException('MySQL backup requires database name and username configuration.');
        }

        $target = $backupDirectory."/database-{$timestamp}.sql";
        $command = [
            config('backup.mysqldump_binary'),
            '--host='.($connection['host'] ?? '127.0.0.1'),
            '--port='.($connection['port'] ?? '3306'),
            '--user='.$username,
        ];

        $command[] = '--result-file='.$target;
        $command[] = $database;

        $env = [];
        if (($connection['password'] ?? '') !== '') {
            $env['MYSQL_PWD'] = $connection['password'];
        }

        $process = new Process($command, null, $env);
        $process->setTimeout(120);
        $process->run();

        @chmod($target, 0600); // AUD-33: backups hold prod data — private by default

        if (! $process->isSuccessful()) {
            throw new \RuntimeException('MySQL backup failed: '.$process->getErrorOutput());
        }

        return $target;
    }

    protected function pruneOldBackups(string $backupDirectory): void
    {
        $retentionDays = max((int) config('backup.retention_days', 7), 1);
        $cutoff = now()->subDays($retentionDays);

        foreach (File::files($backupDirectory) as $file) {
            // Never prune the status marker — a stale marker must stay visible.
            if ($file->getFilename() === 'last-run.json') {
                continue;
            }
            if ($file->getMTime() < $cutoff->timestamp) {
                File::delete($file->getRealPath());
            }
        }
    }

    /**
     * Off-host copy, driven by BACKUP_OFFHOST_PATH. Unset → no-op (skip
     * silently). Copy failure never fails the backup itself — local artifact
     * is still the source of truth.
     */
    protected function copyOffHost(string $target): void
    {
        $offHostPath = config('backup.off_host_path');

        if (blank($offHostPath)) {
            return;
        }

        try {
            File::copy($target, rtrim((string) $offHostPath, '/').'/'.basename($target));
            $this->info('Off-host copy completed.');
        } catch (\Throwable $exception) {
            $this->warn('Off-host copy skipped: '.$exception->getMessage());
        }
    }
}
