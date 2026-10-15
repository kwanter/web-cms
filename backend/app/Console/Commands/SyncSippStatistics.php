<?php

namespace App\Console\Commands;

use App\Models\Setting;
use App\Services\Cache\PublicCacheInvalidator;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\SippSyncService;
use Illuminate\Console\Command;

class SyncSippStatistics extends Command
{
    protected $signature = 'sync:sipp-statistics
        {--month= : Month (01-12). Defaults to current month}
        {--year= : Year (e.g. 2026). Defaults to current year}
        {--previous : Also sync the previous month}
        {--auto : Scheduled mode: sync the current month and advance the public display period forward}';

    protected $description = 'Scrape statistik perkara from SIPP and upsert into case_statistics.';

    public function handle(SippSyncService $service): int
    {
        if (! (IntegrationSettings::toggles()['sipp'] ?? true)) {
            $this->warn('SIPP sync is disabled by settings.');

            return self::SUCCESS;
        }

        if (! IntegrationSettings::statisticsSyncEnabled()) {
            $this->warn('Sinkronisasi statistik dari server ini dimatikan (mode server push).');

            return self::SUCCESS;
        }

        $auto = (bool) $this->option('auto');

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

        if ($auto) {
            // The homepage widget is pinned to active_case_period. Without
            // this advance, an automated sync would fill the database while
            // the public site keeps showing whatever period was seeded.
            // Forward-only: an operator who deliberately pins an older (or a
            // not-yet-current) period is never dragged back or pushed ahead
            // by the scheduler within the same month.
            $this->advanceActivePeriod($months[0][0]);
        }

        app(PublicCacheInvalidator::class)->invalidate();
        $this->info("Done. Total: {$total} rows.");

        return self::SUCCESS;
    }

    /**
     * Move the public display period forward to $period when it is newer.
     * Zero-padded YYYY-MM strings compare correctly as strings.
     */
    private function advanceActivePeriod(string $period): void
    {
        $setting = Setting::query()->where('key', 'active_case_period')->first();

        if (! $setting) {
            return;
        }

        if ((string) $setting->value >= $period) {
            return;
        }

        $setting->value = $period;
        $setting->save();

        $this->info("Active case period advanced to {$period}.");
    }
}
