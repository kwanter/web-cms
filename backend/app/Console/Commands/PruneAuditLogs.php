<?php

namespace App\Console\Commands;

use App\Models\AuditLog;
use Illuminate\Console\Command;

class PruneAuditLogs extends Command
{
    /** Default retention (days) for audit log rows. */
    public const RETENTION_DAYS = 180;

    protected $signature = 'ops:prune-audit-logs
                            {--days= : Number of days of audit logs to retain (default 180)}';

    protected $description = 'Prune audit logs older than the retention period.';

    public function handle(): int
    {
        $retentionDays = (int) ($this->option('days') ?? self::RETENTION_DAYS);

        if ($retentionDays < 1) {
            $this->error('Retention days must be at least 1.');

            return self::FAILURE;
        }

        $cutoff = now()->subDays($retentionDays);

        $deleted = AuditLog::query()
            ->where('created_at', '<', $cutoff)
            ->delete();

        $this->info("Pruned {$deleted} audit log rows older than {$retentionDays} days (before {$cutoff->toDateString()}).");

        return self::SUCCESS;
    }
}
