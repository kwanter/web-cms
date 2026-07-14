<?php

namespace App\Services\Updater;

class VersionChecker
{
    public function current(): string
    {
        return (string) config('updater.current_version', '0.0.0');
    }

    public function isNewer(string $version): bool
    {
        return version_compare($version, $this->current(), '>');
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    public function assertCompatible(array $manifest): void
    {
        if (($manifest['min_php'] ?? null) && version_compare(PHP_VERSION, $manifest['min_php'], '<')) {
            throw new UpdaterException("PHP {$manifest['min_php']} or newer required.");
        }
        if (($manifest['version'] ?? null) && ! $this->isNewer((string) $manifest['version'])) {
            throw new UpdaterException('Release is not newer than installed version.');
        }
    }
}
