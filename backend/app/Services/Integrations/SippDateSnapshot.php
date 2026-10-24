<?php

declare(strict_types=1);

namespace App\Services\Integrations;

/** Prepared source rows captured during the locked single-date sync, not a staging-table reread. */
final class SippDateSnapshot
{
    /** @param list<array<string, mixed>> $rows */
    public function __construct(
        public readonly string $date,
        public readonly string $status,
        public readonly array $rows = [],
        public readonly int $rowsUpserted = 0,
        public readonly int $rowsDeactivated = 0,
        public readonly ?string $failureMessage = null,
        public readonly bool $lockAcquired = true,
        public readonly ?int $activeRunId = null,
    ) {}

    public function isSuccessful(): bool
    {
        return $this->lockAcquired && $this->status === SippSyncService::STATUS_SUCCESS;
    }

    public function isEmpty(): bool
    {
        return $this->rows === [];
    }
}
