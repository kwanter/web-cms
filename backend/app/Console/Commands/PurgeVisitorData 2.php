<?php

namespace App\Console\Commands;

use App\Models\VisitorEvent;
use Illuminate\Console\Command;

class PurgeVisitorData extends Command
{
    protected $signature = 'visitors:purge
                            {--days=90 : Number of days of visitor events to retain}';

    protected $description = 'Purge visitor events older than the retention period.';

    public function handle(): int
    {
        $retentionDays = (int) $this->option('days');

        if ($retentionDays < 1) {
            $this->error('Retention days must be at least 1.');

            return self::FAILURE;
        }

        $cutoff = now()->subDays($retentionDays);

        $deleted = VisitorEvent::query()
            ->where('visited_at', '<', $cutoff)
            ->delete();

        $this->info("Purged {$deleted} visitor events older than {$retentionDays} days (before {$cutoff->toDateString()}).");

        return self::SUCCESS;
    }
}
