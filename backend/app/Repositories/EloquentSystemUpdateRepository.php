<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Models\SystemUpdate;
use WebCms\Updater\Contracts\SystemUpdateRecord;
use WebCms\Updater\Contracts\SystemUpdateRepository;
use WebCms\Updater\V2\LifecycleStatus;

/**
 * Eloquent implementation of the updater's SystemUpdateRepository port.
 *
 * Wraps the four former static call sites verbatim:
 *  - OperationPersistence::loadRow()          -> find()
 *  - OperationPersistence::lockRow()          -> lockForUpdate()
 *  - BootstrapService::assertNoActiveUpdates() -> existsWithStatusIn()
 *  - ReconcilePhase::findDeploymentReceipt()  -> completedLatest()
 */
final class EloquentSystemUpdateRepository implements SystemUpdateRepository
{
    public function find(int $id): ?SystemUpdateRecord
    {
        return SystemUpdate::query()->find($id);
    }

    public function lockForUpdate(int $id): ?SystemUpdateRecord
    {
        return SystemUpdate::query()->whereKey($id)->lockForUpdate()->first();
    }

    public function existsWithStatusIn(array $statuses): bool
    {
        return SystemUpdate::query()
            ->whereIn('status', $statuses)
            ->exists();
    }

    public function completedLatest(): iterable
    {
        return SystemUpdate::query()
            ->where('status', LifecycleStatus::COMPLETED)
            ->latest('id')
            ->get();
    }
}
