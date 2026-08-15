<?php

namespace App\Console\Commands;

use App\Jobs\RunSystemUpdate;
use App\Models\SystemUpdate;
use Illuminate\Console\Command;

class UpdaterInstallCommand extends Command
{
    protected $signature = 'updater:install {version?} {--dry-run}';

    protected $description = 'Install latest Web CMS update from GitHub Releases';

    public function handle(): int
    {
        if ($this->option('dry-run')) {
            if (! config('updater.enabled')) {
                $this->warn('Updater is disabled (UPDATER_ENABLED=false) — a real run would refuse to install.');
            } else {
                $this->info('Dry run OK: updater would check, download, verify, backup, install.');
            }

            return self::SUCCESS;
        }
        $update = SystemUpdate::create([
            'version' => $this->argument('version'),
            'from_version' => config('updater.current_version'),
            'status' => 'queued',
            'channel' => config('updater.channel'),
            'started_at' => now(),
        ]);
        RunSystemUpdate::dispatch($update->id);
        $this->info('Update queued: '.$update->id);

        return self::SUCCESS;
    }
}
