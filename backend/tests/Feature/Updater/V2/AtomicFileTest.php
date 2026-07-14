<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlPlaneException;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class AtomicFileTest extends TestCase
{
    private string $sandbox;

    private AtomicFile $files;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sandbox = storage_path('framework/testing/updater-v2-atomic/'.bin2hex(random_bytes(4)));
        @mkdir($this->sandbox, 0700, true);
        $this->files = new AtomicFile;
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->sandbox);
        parent::tearDown();
    }

    public function test_write_persists_contents_atomically_and_no_temp_remains(): void
    {
        $path = $this->sandbox.'/record.json';

        $this->files->write($path, "body\n");

        $this->assertFileExists($path);
        $this->assertSame("body\n", file_get_contents($path));
        $this->assertSame([], glob($this->sandbox.'/.tmp-*') ?: [], 'no temp file should remain after a successful write');
    }

    public function test_overwrite_replaces_existing_contents(): void
    {
        $path = $this->sandbox.'/record.json';

        $this->files->write($path, 'first');
        $this->files->write($path, 'second');

        $this->assertSame('second', file_get_contents($path));
    }

    public function test_write_json_roundtrip_is_deterministic_and_typed(): void
    {
        $path = $this->sandbox.'/record.json';

        $this->files->writeJson($path, ['operation_id' => 'op-1', 'phase' => 'preflighted', 'nested' => ['a' => 1]]);

        $decoded = $this->files->readJson($path);

        $this->assertSame('op-1', $decoded['operation_id'] ?? null);
        $this->assertSame(['a' => 1], $decoded['nested'] ?? null);
    }

    public function test_read_returns_null_when_missing(): void
    {
        $this->assertNull($this->files->read($this->sandbox.'/missing.json'));
        $this->assertNull($this->files->readJson($this->sandbox.'/missing.json'));
    }

    public function test_read_json_throws_on_corrupt_payload(): void
    {
        $path = $this->sandbox.'/broken.json';
        file_put_contents($path, '{not json');

        $this->expectException(ControlPlaneException::class);
        $this->files->readJson($path);
    }

    public function test_write_fails_when_directory_is_missing(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->files->write($this->sandbox.'/no/such/dir/record.json', 'x');
    }

    public function test_delete_removes_an_existing_file(): void
    {
        $path = $this->sandbox.'/record.json';
        $this->files->write($path, 'x');

        $this->files->delete($path);

        $this->assertFalse($this->files->exists($path));
    }

    public function test_write_rejects_existing_symlink_destination(): void
    {
        $target = $this->sandbox.'/escape-target.json';
        $link = $this->sandbox.'/token-link.json';
        file_put_contents($target, 'outside');

        if (@symlink($target, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->files->write($link, 'should-not-follow');
    }

    public function test_write_json_rejects_existing_symlink_destination(): void
    {
        $target = $this->sandbox.'/escape-json-target.json';
        $link = $this->sandbox.'/journal-link.json';
        file_put_contents($target, '{}');

        if (@symlink($target, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->files->writeJson($link, ['phase' => 'preflighted']);
    }

    public function test_read_rejects_existing_symlink_destination(): void
    {
        $target = $this->sandbox.'/escape-read-target.json';
        $link = $this->sandbox.'/recovery-link.json';
        file_put_contents($target, '{"ok":true}');

        if (@symlink($target, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->files->read($link);
    }

    public function test_read_json_rejects_existing_symlink_destination(): void
    {
        $target = $this->sandbox.'/escape-readjson-target.json';
        $link = $this->sandbox.'/token-read-link.json';
        file_put_contents($target, '{"operation_id":"op-1"}');

        if (@symlink($target, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->files->readJson($link);
    }

    public function test_exclusive_write_still_refuses_existing_regular_file(): void
    {
        $path = $this->sandbox.'/exclusive.json';
        $this->files->writeJson($path, ['a' => 1], 0600, exclusive: true);

        $this->expectException(ControlPlaneException::class);
        $this->files->writeJson($path, ['a' => 2], 0600, exclusive: true);
    }
}
