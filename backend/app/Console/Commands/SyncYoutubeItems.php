<?php

namespace App\Console\Commands;

use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\YoutubeSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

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
        Cache::forget('homepage:payload');
        $this->info("Synced {$count} YouTube videos.");

        return self::SUCCESS;
    }
}
