<?php

namespace Tests\Feature;

use App\Console\Commands\BackupDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Process\Process;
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

    private function seedSqliteSource(): void
    {
        $source = storage_path('app/testing/backup-source.sqlite');
        File::ensureDirectoryExists(dirname($source));
        File::put($source, 'sqlite-backup-source');
        Config::set('database.default', 'sqlite');
        Config::set('database.connections.sqlite.database', $source);
    }

    private function readLastRunMarker(): array
    {
        return json_decode(File::get(BackupDatabase::lastRunPath()), true);
    }

    public function test_remote_push_is_not_attempted_when_url_unset(): void
    {
        $this->seedSqliteSource();
        Config::set('backup.remote_push_url', null);
        Config::set('backup.heartbeat_url', null);

        Http::fake();

        $this->artisan('database:backup')->assertSuccessful();

        Http::assertNothingSent();
        $this->assertArrayNotHasKey('remote_status', $this->readLastRunMarker());
    }

    public function test_remote_push_posts_artifact_and_pings_heartbeat(): void
    {
        $this->seedSqliteSource();
        Config::set('backup.remote_push_url', 'https://example.com/backups');
        Config::set('backup.remote_push_token', 'tok');
        Config::set('backup.heartbeat_url', 'https://example.com/hb');

        Http::fake(['example.com/*' => Http::response('ok')]);

        $this->artisan('database:backup')->assertSuccessful();

        // hasFile() compares raw attachment contents, which are a stream
        // resource here — assert the field name and the body content instead.
        Http::assertSent(fn (Request $request) => $request->hasFile('backup')
            && str_contains($request->body(), 'sqlite-backup-source')
            && $request->url() === 'https://example.com/backups'
            && $request->hasHeader('Authorization', 'Bearer tok'));
        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === 'https://example.com/hb');

        $this->assertSame('success', $this->readLastRunMarker()['remote_status']);
    }

    public function test_remote_push_with_passphrase_sends_encrypted_artifact_and_round_trips(): void
    {
        $this->seedSqliteSource();
        Config::set('backup.remote_push_url', 'https://example.com/backups');
        Config::set('backup.remote_passphrase', 'drill-phrase-2026');

        $captured = '';
        Http::fake(function (Request $request) use (&$captured) {
            $captured = $request->body();

            return Http::response('ok');
        });

        $this->artisan('database:backup')->assertSuccessful();

        // Plaintext never leaves the host; the encrypted temp file is cleaned up.
        $this->assertNotSame('', $captured);
        $this->assertStringNotContainsString('sqlite-backup-source', $captured);
        $this->assertEmpty(collect(File::files(storage_path('app/backups')))
            ->filter(fn ($file) => str_ends_with($file->getFilename(), '.enc')));

        // Encryption round-trip: the off-site artifact must be restorable.
        $plain = storage_path('app/testing/roundtrip.sqlite');
        File::put($plain, 'sqlite-backup-source');
        $encrypt = new \ReflectionMethod(new BackupDatabase, 'encryptArtifact');
        $encrypted = (string) $encrypt->invoke(new BackupDatabase, $plain);

        $decrypted = $plain.'.dec';
        $decrypt = new Process([
            'openssl', 'enc', '-aes-256-cbc', '-pbkdf2', '-d',
            '-in', $encrypted, '-out', $decrypted,
            '-pass', 'env:BACKUP_REMOTE_PASSPHRASE',
        ], null, ['BACKUP_REMOTE_PASSPHRASE' => 'drill-phrase-2026']);
        $decrypt->run();

        $this->assertTrue($decrypt->isSuccessful(), $decrypt->getErrorOutput());
        $this->assertSame('sqlite-backup-source', File::get($decrypted));

        File::delete([$plain, $encrypted, $decrypted]);
    }

    public function test_remote_push_failure_is_fail_soft(): void
    {
        $this->seedSqliteSource();
        Config::set('backup.remote_push_url', 'https://example.com/backups');
        Http::fake(['example.com/*' => Http::response('boom', 500)]);

        $this->artisan('database:backup')
            ->expectsOutputToContain('Remote push skipped')
            ->assertSuccessful();

        $marker = $this->readLastRunMarker();
        $this->assertSame('success', $marker['status']);
        $this->assertSame('failed', $marker['remote_status']);
        $this->assertArrayHasKey('path', $marker);
    }

    public function test_remote_push_to_private_address_is_rejected_fail_soft(): void
    {
        $this->seedSqliteSource();
        Config::set('backup.remote_push_url', 'http://192.168.1.10/backups');
        Http::fake();

        $this->artisan('database:backup')
            ->expectsOutputToContain('Remote push skipped')
            ->assertSuccessful();

        $this->assertSame('failed', $this->readLastRunMarker()['remote_status']);
    }

    public function test_backup_failure_pings_heartbeat_fail_url(): void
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
        Config::set('backup.heartbeat_url', 'https://example.com/hb');

        Http::fake(['example.com/*' => Http::response()]);

        $this->artisan('database:backup')->assertFailed();

        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === 'https://example.com/hb/fail');
    }
}
