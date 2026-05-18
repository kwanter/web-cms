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
        foreach (new \RecursiveIteratorIterator($tar) as $file) {
            $name = str_replace('\\', '/', (string) $file->getPathName());
            if (str_contains($name, '../') || str_starts_with($name, '/') || preg_match('#(^|/)\.\.($|/)#', $name)) {
                throw new UpdaterException("Unsafe archive path: {$name}");
            }
        }
    }
}
