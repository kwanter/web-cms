<?php

namespace App\Console\Commands;

use App\Support\Heartbeat;
use App\Support\MySqlDump;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process;

class BackupDatabase extends Command
{
    protected $signature = 'database:backup';

    protected $description = 'Create a real database backup with retention handling for SQLite or MySQL.';

    public static function directoryFor(string $storage): string
    {
        // cPanel can place the entire Laravel tree under the apex document root.
        $root = strstr($storage, '/public_html/', true);

        return $root === false ? $storage.'/app/backups' : $root.'/web-cms-backups';
    }

    public function handle(): int
    {
        $backupDirectory = self::directoryFor(storage_path());
        File::ensureDirectoryExists(dirname(self::lastRunPath()), 0700);

        $connection = config('database.default');
        $timestamp = now()->format('Ymd-His');

        try {
            File::ensureDirectoryExists($backupDirectory, 0700);
            if (is_link($backupDirectory) || ! is_writable($backupDirectory)) {
                throw new \RuntimeException('Unsafe or unavailable backup directory.');
            }
            $target = match ($connection) {
                'sqlite' => $this->backupSqlite($backupDirectory, $timestamp),
                'mysql' => $this->backupMysql($backupDirectory, $timestamp),
                default => throw new \RuntimeException("Unsupported database driver [{$connection}] for automated backup."),
            };

            $this->pruneOldBackups($backupDirectory);
            $offHost = $this->copyOffHost($target);
            $remote = $this->pushRemote($target);
            $this->writeLastRun('success', $target, $offHost['status'] ?? null, $offHost['path'] ?? null, $remote['status'] ?? null);
            Heartbeat::ping(config('backup.heartbeat_url'));
            $this->info("Backup created at [{$target}].");

            return self::SUCCESS;
        } catch (\Throwable $exception) {
            $this->writeLastRun('failure');
            Heartbeat::ping(config('backup.heartbeat_url'), ok: false);
            $this->error($exception->getMessage());

            return self::FAILURE;
        }
    }

    /**
     * Status marker read by IntegrationHealthWidget. Written on success AND
     * failure so a silently-dead cron is distinguishable from a failed run.
     */
    protected function writeLastRun(string $status, ?string $path = null, ?string $offHostStatus = null, ?string $offHostPath = null, ?string $remoteStatus = null): void
    {
        File::put($this->lastRunPath(), (string) json_encode(array_filter([
            'status' => $status,
            'finished_at' => now()->toIso8601String(),
            'path' => $path,
            'off_host_status' => $offHostStatus,
            'off_host_path' => $offHostPath,
            'remote_status' => $remoteStatus,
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
        $binary = (string) config('backup.mysqldump_binary');
        if (! function_exists('proc_open') || (! is_executable($binary) && (new ExecutableFinder)->find($binary) === null)) {
            $this->info('Using native PHP dump for MySQL base tables.');

            return $this->backupNative($target);
        }

        $command = [
            $binary,
            '--host='.($connection['host'] ?? '127.0.0.1'),
            '--port='.($connection['port'] ?? '3306'),
            '--user='.$username,
            '--single-transaction',
            '--routines',
            '--events',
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

    protected function nativeDumper(): MySqlDump
    {
        return MySqlDump::connect(config('database.connections.mysql'));
    }

    private function backupNative(string $target): string
    {
        $temporary = $target.'.part';
        $stream = fopen($temporary, 'xb');
        if ($stream === false) {
            throw new \RuntimeException('Cannot create the temporary SQL backup.');
        }

        try {
            if (! chmod($temporary, 0600) || file_exists($target)) {
                throw new \RuntimeException('Cannot secure a new SQL backup.');
            }
            $this->nativeDumper()->writeTo($stream);
            if (! fflush($stream) || ! fclose($stream) || ! rename($temporary, $target)) {
                throw new \RuntimeException('Cannot finalize the SQL backup.');
            }
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
            if (is_file($temporary)) {
                unlink($temporary);
            }
        }

        return $target;
    }

    protected function pruneOldBackups(string $backupDirectory): void
    {
        $retentionDays = max((int) config('backup.retention_days', 7), 1);
        $cutoff = now()->subDays($retentionDays);

        foreach (File::files($backupDirectory) as $file) {
            // Never prune the status marker — a stale marker must stay visible.
            if ($file->isLink() || ! preg_match('/^database-\d{8}-\d{6}\.(sql|sqlite)$/D', $file->getFilename())) {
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
     *
     * @return array{status: string, path: string|null}|null
     */
    protected function copyOffHost(string $target): ?array
    {
        $offHostPath = config('backup.off_host_path');

        if (blank($offHostPath)) {
            return null;
        }

        $destination = rtrim((string) $offHostPath, '/').'/'.basename($target);

        try {
            File::copy($target, $destination);
            $this->info('Off-host copy completed.');
        } catch (\Throwable $exception) {
            $this->warn('Off-host copy skipped: '.$exception->getMessage());

            return ['status' => 'failed', 'path' => null];
        }

        try {
            $this->pruneOffHost((string) $offHostPath);
        } catch (\Throwable) {
            // Prune failure must not flip the backup run marker to failure.
            $this->warn('Off-host prune skipped.');
        }

        return ['status' => 'success', 'path' => $destination];
    }

    /**
     * Keep the N newest backup artifacts in the off-host directory.
     */
    protected function pruneOffHost(string $offHostDirectory): void
    {
        $retain = max((int) config('backup.off_host_retention_count', 14), 1);

        $files = collect(File::files($offHostDirectory))
            ->filter(fn ($file) => str_starts_with($file->getFilename(), 'database-'))
            ->sortByDesc(fn ($file) => $file->getMTime());

        $files->slice($retain)->each(fn ($file) => File::delete($file->getRealPath()));
    }

    /**
     * Off-site push, driven by BACKUP_REMOTE_PUSH_URL. Unset → no-op. Push
     * failures never fail the backup — same fail-soft rule as the off-host
     * copy. When BACKUP_REMOTE_PASSPHRASE is set the artifact is encrypted
     * (openssl AES-256-CBC + PBKDF2) before it leaves the host; without a
     * passphrase copy outside this machine the off-site artifact is
     * unrestorable, so treat the passphrase as part of the restore kit.
     *
     * @return array{status: string}|null
     */
    protected function pushRemote(string $target): ?array
    {
        $url = config('backup.remote_push_url');

        if (blank($url)) {
            return null;
        }

        $payload = $target;

        try {
            if (! blank(config('backup.remote_passphrase'))) {
                $payload = $this->encryptArtifact($target);
            }

            $request = Http::withOptions(SafeOutboundUrl::fetchOptions((string) $url))
                ->timeout(180);

            if (! blank(config('backup.remote_push_token'))) {
                $request = $request->withToken((string) config('backup.remote_push_token'));
            }

            $request->attach('backup', fopen($payload, 'rb'), basename($payload))
                ->post((string) $url)
                ->throw();

            $this->info('Remote push completed.');

            return ['status' => 'success'];
        } catch (\Throwable $exception) {
            $this->warn('Remote push skipped: '.$exception->getMessage());

            return ['status' => 'failed'];
        } finally {
            if ($payload !== $target && File::exists($payload)) {
                @File::delete($payload);
            }
        }
    }

    /**
     * Encrypt an artifact via openssl. The passphrase travels through the
     * process environment, never argv — same pattern as MYSQL_PWD for
     * mysqldump in backupMysql().
     */
    protected function encryptArtifact(string $path): string
    {
        $encryptedPath = $path.'.enc';

        $process = new Process([
            config('backup.openssl_binary'),
            'enc',
            '-aes-256-cbc',
            '-pbkdf2',
            '-in', $path,
            '-out', $encryptedPath,
            '-pass', 'env:BACKUP_REMOTE_PASSPHRASE',
        ], null, ['BACKUP_REMOTE_PASSPHRASE' => (string) config('backup.remote_passphrase')]);

        $process->setTimeout(120);
        $process->run();

        if (! $process->isSuccessful() || ! File::exists($encryptedPath)) {
            throw new \RuntimeException('Backup encryption failed: '.$process->getErrorOutput());
        }

        @chmod($encryptedPath, 0600); // AUD-33: encrypted or not, prod data by default

        return $encryptedPath;
    }
}
