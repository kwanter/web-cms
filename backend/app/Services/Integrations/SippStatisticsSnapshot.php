<?php

declare(strict_types=1);

namespace App\Services\Integrations;

/**
 * Validated authoritative statistics snapshot for one period, read straight
 * from the SIPP statistics API — not a staging-table reread. Rows are the
 * published set only: suppressed source entries are validated (their
 * classification IDs count toward uniqueness) but never stored, logged or
 * pushed, so their figures cannot leak.
 *
 * @property list<array<string, mixed>> $rows
 */
final class SippStatisticsSnapshot
{
    /**
     * @param  string  $period  YYYY-MM, proven to match the source meta
     * @param  list<array<string, mixed>>  $rows  published rows, each carrying an integer sipp_classification_id
     * @param  int  $suppressedCount  source rows dropped as suppressed (figures never read)
     * @param  int  $totalSisa  source meta total the published sisa figures were reconciled against
     */
    public function __construct(
        public readonly string $period,
        public readonly int $year,
        public readonly int $month,
        public readonly string $sourceUrl,
        public readonly array $rows,
        public readonly int $suppressedCount,
        public readonly int $totalSisa,
    ) {}

    public function isEmpty(): bool
    {
        return $this->rows === [];
    }
}
