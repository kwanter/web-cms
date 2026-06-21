<?php

namespace App\Console\Commands;

use App\Services\Updater\GitHubReleaseClient;
use App\Services\Updater\UpdaterException;
use App\Services\Updater\VersionChecker;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class UpdaterAutoCheck extends Command
{
    protected $signature = 'updater:auto-check';

    protected $description = 'Check GitHub for a newer release and cache the result for the admin UI.';

    public function handle(GitHubReleaseClient $github, VersionChecker $versions): int
    {
        try {
            $release = $github->latest();
        } catch (UpdaterException $exception) {
            Cache::put('updater:auto-check', [
                'checked_at' => now()->toIso8601String(),
                'error' => $exception->getMessage(),
            ], now()->addHours(6));

            $this->warn("Auto-check failed: {$exception->getMessage()}");

            return self::SUCCESS;
        }

        $isNewer = $versions->isNewer($release['version']);

        Cache::put('updater:auto-check', [
            'checked_at' => now()->toIso8601String(),
            'latest_version' => $release['version'],
            'current_version' => $versions->current(),
            'update_available' => $isNewer,
            'release_url' => $release['release_url'] ?? null,
            'published_at' => $release['published_at'] ?? null,
            'body' => $release['body'] ?? null,
        ], now()->addHours(6));

        $this->info("Auto-check complete. Latest: {$release['version']}, update available: ".($isNewer ? 'yes' : 'no'));

        return self::SUCCESS;
    }
}
