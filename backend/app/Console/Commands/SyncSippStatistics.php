<?php

namespace App\Console\Commands;

use App\Services\Cache\PublicCacheInvalidator;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\SippSyncService;
use Illuminate\Console\Command;

class SyncSippStatistics extends Command
{
    protected $signature = 'sync:sipp-statistics
        {--month= : Month (01-12). Defaults to current month}
        {--year= : Year (e.g. 2026). Defaults to current year}
        {--previous : Also sync the previous month}';

    protected $description = 'Scrape statistik perkara from SIPP and upsert into case_statistics.';

    public function handle(SippSyncService $service): int
    {
        if (! (IntegrationSettings::toggles()['sipp'] ?? true)) {
            $this->warn('SIPP sync is disabled by settings.');

            return self::SUCCESS;
        }

        $now = now();
        $year = (string) $this->option('year') ?: $now->year;
        $month = (string) $this->option('month') ?: $now->format('m');

        $months = [["{$year}-{$month}", $month, $year]];

        if ($this->option('previous')) {
            $prev = $now->subMonth();
            $prevYear = (string) $this->option('year') ?: $prev->year;
            $prevMonth = (string) $this->option('month') ?: $prev->format('m');
            $months[] = ["{$prevYear}-{$prevMonth}", $prevMonth, $prevYear];
        }

        $total = 0;
        foreach ($months as [$label, $m, $y]) {
            $this->info("Syncing statistics for {$label}...");
            $count = $service->syncStatistics($m, $y);
            $this->info("  → Synced {$count} rows for {$label}.");
            $total += $count;
        }

        app(PublicCacheInvalidator::class)->invalidate();
        $this->info("Done. Total: {$total} rows.");

        return self::SUCCESS;
    }
}
