<?php

namespace App\Console\Commands;

use App\Services\Cache\PublicCacheInvalidator;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\YoutubeSyncService;
use App\Support\Heartbeat;
use Illuminate\Console\Command;
use Throwable;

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

        try {
            $count = $service->sync();
            app(PublicCacheInvalidator::class)->invalidate();
            $this->info("Synced {$count} YouTube videos.");
        } catch (Throwable $exception) {
            Heartbeat::ping(config('backup.integration_sync_heartbeat_url'), ok: false);

            throw $exception;
        }

        Heartbeat::ping(config('backup.integration_sync_heartbeat_url'));

        return self::SUCCESS;
    }
}
