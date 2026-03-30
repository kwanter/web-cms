<?php

namespace App\Console\Commands;

use App\Support\Integrations\IntegrationSettings;
use App\Support\Integrations\SippSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class SyncSippSchedules extends Command
{
    protected $signature = 'integrations:sync-sipp';

    protected $description = 'Sync the configured SIPP hearing schedule into the CMS cache.';

    public function handle(SippSyncService $service): int
    {
        if (! (IntegrationSettings::toggles()['sipp'] ?? true)) {
            $this->warn('SIPP sync is disabled by settings.');

            return self::SUCCESS;
        }

        $count = $service->sync();
        Cache::forget('homepage:payload');
        $this->info("Synced {$count} SIPP schedule rows.");

        return self::SUCCESS;
    }
}
