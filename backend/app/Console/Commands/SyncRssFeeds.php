<?php

namespace App\Console\Commands;

use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\RssSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class SyncRssFeeds extends Command
{
    protected $signature = 'integrations:sync-rss';

    protected $description = 'Sync MA and Badilum RSS feeds into the CMS cache.';

    public function handle(RssSyncService $service): int
    {
        if (! (IntegrationSettings::toggles()['rss'] ?? true)) {
            $this->warn('RSS sync is disabled by settings.');

            return self::SUCCESS;
        }

        $count = $service->sync();
        Cache::forget('homepage:payload');
        $this->info("Synced {$count} RSS items.");

        return self::SUCCESS;
    }
}
