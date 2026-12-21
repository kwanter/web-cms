<?php

namespace Tests\Feature;

use App\Console\Commands\BackupDatabase;
use App\Support\MySqlDump;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use PDO;
use PDOStatement;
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

    public function test_mysql_backup_falls_back_to_native_dump_when_mysqldump_cannot_run(): void
    {
        Config::set('database.default', 'mysql');
        Config::set('database.connections.mysql', [
            'driver' => 'mysql',
            'host' => '127.0.0.1',
            'port' => '3306',
            'database' => 'cms',
            'username' => 'backup_user',
            'password' => 'secret',
        ]);
        Config::set('backup.mysqldump_binary', storage_path('app/testing/no-such-mysqldump'));

        $this->bindNativeDumper($this->fakeMySqlPdo());

        $this->artisan('database:backup')
            ->expectsOutputToContain('native PHP dump')
            ->assertSuccessful();

        $marker = $this->readLastRunMarker();
        $this->assertSame('success', $marker['status']);
        $sql = File::get($marker['path']);

        $this->assertStringContainsString('/*!50503 SET NAMES utf8mb4 */;', $sql);
        $this->assertStringContainsString("SET TIME_ZONE='+00:00'", $sql);
        $this->assertStringContainsString("-- Server version\t8.0.46-cll-lve", $sql);
        $this->assertStringContainsString("DROP TABLE IF EXISTS `posts`;\n/*!40101 SET @saved_cs_client", $sql);
        // Generated columns are excluded; ON UPDATE timestamps are kept.
        $this->assertStringContainsString("INSERT INTO `posts` (`id`, `title`, `updated_at`) VALUES\n(1, 'It''s live', '2026-12-21 13:00:00'),\n(2, NULL, '2026-12-21 13:00:01');\n", $sql);
        $this->assertStringContainsString('-- Dumping data for table `empty`', $sql);
        $this->assertStringNotContainsString('INSERT INTO `empty`', $sql);
        $this->assertStringNotContainsString('v_posts', $sql);
        $this->assertMatchesRegularExpression('/-- Dump completed on \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\n$/', $sql);
        $this->assertSame(0600, fileperms($marker['path']) & 0777);
    }

    public function test_cpanel_backup_directory_is_outside_the_shared_document_root(): void
    {
        $this->assertSame('/home/account/web-cms-backups', BackupDatabase::directoryFor('/home/account/public_html/web-cms/backend/storage'));
        $this->assertSame('/srv/cms/storage/app/backups', BackupDatabase::directoryFor('/srv/cms/storage'));
    }

    public function test_native_failure_does_not_publish_a_partial_dump(): void
    {
        Config::set('database.default', 'mysql');
        Config::set('database.connections.mysql.database', 'cms');
        Config::set('database.connections.mysql.username', 'backup_user');
        Config::set('backup.mysqldump_binary', storage_path('app/testing/no-such-mysqldump'));
        $pdo = $this->createMock(PDO::class);
        $pdo->method('query')->willReturn(false);
        $this->bindNativeDumper($pdo);

        $this->artisan('database:backup')->assertFailed();
        $this->assertSame('failure', $this->readLastRunMarker()['status']);
        $this->assertSame([], glob(storage_path('app/backups/database-*')));
    }

    public function test_backup_runs_on_the_hour_so_the_cpanel_hourly_cron_catches_it(): void
    {
        $this->artisan('schedule:list')->assertSuccessful();
        $events = collect($this->app->make(Schedule::class)->events())
            ->filter(fn ($event) => $event->description === 'database:backup' || str_contains((string) $event->command, 'database:backup'));
        $this->assertCount(1, $events);
        $event = $events->first();

        $this->assertNotNull($event);
        $this->assertSame('0 1 * * *', $event->expression);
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

    private function bindNativeDumper(PDO $pdo): void
    {
        $this->app->instance(BackupDatabase::class, new class($pdo) extends BackupDatabase
        {
            public function __construct(private readonly PDO $pdo)
            {
                parent::__construct();
            }

            protected function nativeDumper(): MySqlDump
            {
                return new MySqlDump($this->pdo);
            }
        });
    }

    /**
     * A PDO that answers the exact statements MySqlDump issues for a two-table
     * database: `posts` (one virtual column, one empty-table sibling, one view).
     */
    private function fakeMySqlPdo(): PDO
    {
        $statement = function (array $rows) {
            $mock = $this->createMock(PDOStatement::class);
            $mock->method('fetchAll')->willReturn($rows);
            $mock->method('closeCursor')->willReturn(true);
            $mock->method('fetch')->willReturnOnConsecutiveCalls(...[...$rows, false]);

            return $mock;
        };

        $pdo = $this->createMock(PDO::class);
        $pdo->method('exec')->willReturn(0);
        $pdo->method('quote')->willReturnCallback(fn (string $value) => "'".str_replace("'", "''", $value)."'");
        $pdo->method('query')->willReturnCallback(
            fn (string $sql): PDOStatement => match (true) {
                $sql === 'SELECT DATABASE()' => $statement([['DATABASE()' => 'cms']]),
                $sql === 'SELECT VERSION()' => $statement([['VERSION()' => '8.0.46-cll-lve']]),
                str_starts_with($sql, 'SHOW FULL TABLES') => $statement([
                    ['Tables_in_cms' => 'posts', 'Table_type' => 'BASE TABLE'],
                    ['Tables_in_cms' => 'empty', 'Table_type' => 'BASE TABLE'],
                    ['Tables_in_cms' => 'v_posts', 'Table_type' => 'VIEW'],
                ]),
                $sql === 'SHOW COLUMNS FROM `posts`' => $statement([
                    ['Field' => 'id', 'Type' => 'bigint unsigned', 'Null' => 'NO', 'Key' => 'PRI', 'Default' => null, 'Extra' => 'auto_increment'],
                    ['Field' => 'title', 'Type' => 'varchar(255)', 'Null' => 'NO', 'Key' => '', 'Default' => null, 'Extra' => ''],
                    ['Field' => 'sort', 'Type' => 'varchar(255)', 'Null' => 'YES', 'Key' => '', 'Default' => null, 'Extra' => 'VIRTUAL GENERATED'],
                    ['Field' => 'updated_at', 'Type' => 'timestamp', 'Null' => 'YES', 'Key' => '', 'Default' => null, 'Extra' => 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP'],
                ]),
                $sql === 'SHOW COLUMNS FROM `empty`' => $statement([
                    ['Field' => 'id', 'Type' => 'int', 'Null' => 'NO', 'Key' => 'PRI', 'Default' => null, 'Extra' => 'auto_increment'],
                ]),
                $sql === 'SHOW CREATE TABLE `posts`' => $statement([[
                    'Table' => 'posts',
                    'Create Table' => "CREATE TABLE `posts` (\n  `id` bigint unsigned PRIMARY KEY AUTO_INCREMENT,\n  `title` varchar(255),\n  `updated_at` timestamp NULL,\n  `sort` varchar(255) GENERATED ALWAYS AS (upper(`title`)) VIRTUAL\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
                ]]),
                $sql === 'SHOW CREATE TABLE `empty`' => $statement([[
                    'Table' => 'empty',
                    'Create Table' => "CREATE TABLE `empty` (\n  `id` int PRIMARY KEY AUTO_INCREMENT\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
                ]]),
                $sql === 'SELECT `id`, `title`, `updated_at` FROM `posts`' => $statement([
                    ['id' => 1, 'title' => "It's live", 'updated_at' => '2026-12-21 13:00:00'],
                    ['id' => 2, 'title' => null, 'updated_at' => '2026-12-21 13:00:01'],
                ]),
                $sql === 'SELECT `id` FROM `empty`' => $statement([]),
                default => throw new \RuntimeException("Unexpected query: {$sql}"),
            },
        );

        return $pdo;
    }
}
