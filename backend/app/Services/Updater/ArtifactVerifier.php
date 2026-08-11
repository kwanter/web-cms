<?php

namespace App\Services\Updater;

use PharData;

class ArtifactVerifier
{
    public function verifyChecksum(string $path, string $checksumText): string
    {
        preg_match('/[a-fA-F0-9]{64}/', $checksumText, $m);
        $expected = strtolower($m[0] ?? '');
        $actual = hash_file('sha256', $path);
        if ($expected === '' || ! hash_equals($expected, $actual)) {
            throw new UpdaterException('Artifact checksum mismatch.');
        }

        return $actual;
    }

    public function assertTarSafe(string $path): void
    {
        try {
            $tar = new PharData($path);
        } catch (\Throwable $e) {
            throw new UpdaterException('Invalid tar archive: '.$e->getMessage());
        }
        // NB: the name check below is best-effort — PharData normalizes `..`
        // away when reading, so it can only catch leading-/ and literal ../ in
        // names PharData preserves. The operative UPD-C1 defense is the
        // member-type rejection in assertNoUnsafeMemberTypes() plus GNU tar's
        // own stripping of `../`/absolute names at extraction time.
        foreach (new \RecursiveIteratorIterator($tar) as $file) {
            $name = str_replace('\\', '/', (string) $file->getPathName());
            if (str_contains($name, '../') || str_starts_with($name, '/') || preg_match('#(^|/)\.\.($|/)#', $name)) {
                throw new UpdaterException("Unsafe archive path: {$name}");
            }
        }

        // AUD-20 (UPD-C1): reject non-regular members via the tar type flag
        // (first char of the permission column in `tar -tvf`). GNU tar
        // resolves later members through an already-extracted symlink, so a
        // link/char/block/fifo member lets the archive write outside the
        // staging root even when every name is lexically safe.
        $this->assertNoUnsafeMemberTypes($path);
    }

    private function assertNoUnsafeMemberTypes(string $path): void
    {
        if (! function_exists('exec')) {
            return;
        }

        $listing = [];
        exec('tar -tvf '.escapeshellarg($path).' 2>&1', $listing, $code);
        if ($code !== 0) {
            throw new UpdaterException('Unable to list tar members for safety check.');
        }

        foreach ($listing as $line) {
            if (preg_match('/^([bclpsD])/', $line, $m)) {
                throw new UpdaterException("Unsafe archive member type '{$m[1]}': {$line}");
            }
        }
    }
}
