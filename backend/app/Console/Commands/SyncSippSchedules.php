<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\SippSyncService;
use App\Services\Integrations\SippSyncSummary;
use Illuminate\Console\Command;

class SyncSippSchedules extends Command
{
    protected $signature = 'integrations:sync-sipp';

    protected $description = 'Sync the configured SIPP hearing schedule (today through today + 14 days) into the CMS cache.';

    public function handle(SippSyncService $service): int
    {
        if (! (IntegrationSettings::toggles()['sipp'] ?? true)) {
            $this->warn('SIPP sync is disabled by settings.');

            return self::SUCCESS;
        }

        $summary = $service->syncRollingWindow();

        $this->renderSummary($summary);

        // Locked/skipped entrances return a RUNNING status without writing a row.
        // Treat as success at the CLI level (the active run is the source of truth).
        return self::SUCCESS;
    }

    protected function renderSummary(SippSyncSummary $summary): void
    {
        if (! $summary->lock['acquired']) {
            $this->warn('Another SIPP sync is active'.($summary->activeRunId !== null ? " (run #{$summary->activeRunId})" : '').'; skipping.');

            return;
        }

        $statusLabel = strtoupper($summary->status);
        $date = $summary->date;
        $requestedCount = count($summary->requestedDates);
        $successfulCount = count($summary->successfulDates);
        $failedCount = count($summary->failedDates);

        if ($date !== null && $requestedCount === 1) {
            $this->info("SIPP single-date sync ({$date}) — {$statusLabel}.");
        } else {
            $this->info("SIPP rolling-window sync — {$statusLabel}. Requested: {$requestedCount}, successful: {$successfulCount}, failed: {$failedCount}.");
        }

        $this->info("Rows upserted: {$summary->rowsUpserted}. Rows deactivated: {$summary->rowsDeactivated}.");

        foreach ($summary->failedDates as $failed) {
            $this->warn("  Failed date {$failed['date']}: {$failed['message']}");
        }

        foreach ($summary->warnings as $warning) {
            $this->warn("  Warning: {$warning}");
        }
    }
}
