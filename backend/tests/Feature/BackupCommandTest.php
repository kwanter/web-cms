<?php

namespace Tests\Feature;

use App\Console\Commands\BackupDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class BackupCommandTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        File::ensureDirectoryExists(storage_path('app/backups'));
        File::cleanDirectory(storage_path('app/backups'));
    }

    public function test_backup_command_creates_sqlite_backup(): void
    {
        $source = storage_path('app/testing/backup-source.sqlite');
        File::ensureDirectoryExists(dirname($source));
        File::put($source, 'sqlite-backup-source');
        Config::set('database.default', 'sqlite');
        Config::set('database.connections.sqlite.database', $source);

        $this->artisan('database:backup')
            ->assertSuccessful();

        $this->assertNotEmpty(File::files(storage_path('app/backups')));

        $marker = json_decode(File::get(BackupDatabase::lastRunPath()), true);
        $this->assertSame('success', $marker['status']);
        $this->assertArrayHasKey('finished_at', $marker);
        $this->assertArrayHasKey('path', $marker);
    }

    public function test_backup_command_fails_cleanly_for_missing_mysql_credentials(): void
    {
        Config::set('database.default', 'mysql');
        Config::set('database.connections.mysql', [
            'driver' => 'mysql',
            'host' => '127.0.0.1',
            'port' => '3306',
            'database' => null,
            'username' => null,
            'password' => null,
        ]);

        $this->artisan('database:backup')
            ->expectsOutputToContain('MySQL backup requires database name and username configuration.')
            ->assertFailed();

        $marker = json_decode(File::get(BackupDatabase::lastRunPath()), true);
        $this->assertSame('failure', $marker['status']);
        $this->assertArrayNotHasKey('path', $marker);
    }

    public function test_off_host_copy_is_recorded_in_marker_and_pruned_to_retention_count(): void
    {
        $source = storage_path('app/testing/backup-source.sqlite');
        File::ensureDirectoryExists(dirname($source));
        File::put($source, 'sqlite-backup-source');
        Config::set('database.default', 'sqlite');
        Config::set('database.connections.sqlite.database', $source);

        $offHost = storage_path('app/testing/offhost');
        File::ensureDirectoryExists($offHost);
        File::cleanDirectory($offHost);
        foreach (range(1, 16) as $i) {
            File::put($offHost.'/database-20260101-000'.$i.'.sqlite', 'old');
        }
        Config::set('backup.off_host_path', $offHost);
        Config::set('backup.off_host_retention_count', 14);

        $this->artisan('database:backup')
            ->assertSuccessful();

        $marker = json_decode(File::get(BackupDatabase::lastRunPath()), true);
        $this->assertSame('success', $marker['off_host_status']);
        $this->assertStringStartsWith($offHost.'/', $marker['off_host_path']);

        $remaining = collect(File::files($offHost))
            ->filter(fn ($file) => str_starts_with($file->getFilename(), 'database-'))
            ->count();
        $this->assertSame(14, $remaining);
    }
}
