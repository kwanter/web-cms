<?php

namespace App\Console\Commands;

use App\Support\Integrations\IntegrationSettings;
use App\Support\Integrations\RssSyncService;
use Illuminate\Console\Command;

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
        $this->info("Synced {$count} RSS items.");

        return self::SUCCESS;
    }
}
