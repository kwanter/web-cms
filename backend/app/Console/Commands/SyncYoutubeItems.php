<?php

namespace App\Console\Commands;

use App\Support\Integrations\IntegrationSettings;
use App\Support\Integrations\YoutubeSyncService;
use Illuminate\Console\Command;

class SyncYoutubeItems extends Command
{
    protected $signature = 'integrations:sync-youtube';

    protected $description = 'Sync the configured YouTube feed into the CMS cache.';

    public function handle(YoutubeSyncService $service): int
    {
        if (! (IntegrationSettings::toggles()['youtube'] ?? true)) {
            $this->warn('YouTube sync is disabled by settings.');

            return self::SUCCESS;
        }

        $count = $service->sync();
        $this->info("Synced {$count} YouTube videos.");

        return self::SUCCESS;
    }
}
