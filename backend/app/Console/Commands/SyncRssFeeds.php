<?php

namespace App\Console\Commands;

use App\Services\Cache\PublicCacheInvalidator;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\RssSyncService;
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
        app(PublicCacheInvalidator::class)->invalidate();
        $this->info("Synced {$count} RSS items.");

        return self::SUCCESS;
    }
}
