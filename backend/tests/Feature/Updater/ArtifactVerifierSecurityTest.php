<?php

namespace Tests\Feature\Updater;

use App\Services\Updater\ArtifactVerifier;
use App\Services\Updater\UpdaterException;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class ArtifactVerifierSecurityTest extends TestCase
{
    private string $dir;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dir = sys_get_temp_dir().'/aud-av-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->dir);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->dir);
        parent::tearDown();
    }

    public function test_rejects_symlink_member(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        symlink('payload.txt', $this->dir.'/link.txt');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf a.tar payload.txt link.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Unsafe archive member type');

        (new ArtifactVerifier)->assertTarSafe($this->dir.'/a.tar');
    }

    public function test_accepts_regular_members(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf a.tar payload.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $this->addToAssertionCount(1);
        (new ArtifactVerifier)->assertTarSafe($this->dir.'/a.tar');
    }

    public function test_rejects_traversal_member_name(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf a.tar payload.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        // Craft a tar whose member name contains ../ via a transform.
        exec('cd '.escapeshellarg($this->dir).' && tar -cf evil.tar --transform="s|payload.txt|../evil.txt|" payload.txt 2>&1', $out2, $code2);
        if ($code2 !== 0) {
            $this->markTestSkipped('tar transform unavailable');
        }

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Unsafe archive path');

        (new ArtifactVerifier)->assertTarSafe($this->dir.'/evil.tar');
    }
}
