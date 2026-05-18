<?php

namespace App\Console\Commands;

use App\Services\Updater\GitHubReleaseClient;
use App\Services\Updater\VersionChecker;
use Illuminate\Console\Command;

class UpdaterCheckCommand extends Command
{
    protected $signature = 'updater:check';

    protected $description = 'Check latest GitHub release for Web CMS updates';

    public function handle(GitHubReleaseClient $github, VersionChecker $versions): int
    {
        $release = $github->latest();
        $this->info('Current: '.$versions->current());
        $this->info('Latest: '.$release['version']);
        $this->line($versions->isNewer($release['version']) ? 'Update available.' : 'Already up to date.');

        return self::SUCCESS;
    }
}
