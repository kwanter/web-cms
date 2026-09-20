<?php

declare(strict_types=1);

namespace WebCms\Updater\Contracts;

interface SystemUpdateRepository
{
    public function find(int $id): ?SystemUpdateRecord;

    public function lockForUpdate(int $id): ?SystemUpdateRecord;

    /** @param array<int, string> $statuses */
    public function existsWithStatusIn(array $statuses): bool;

    /** @return iterable<SystemUpdateRecord> latest completed first */
    public function completedLatest(): iterable;
}
