<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use App\Models\SystemUpdate;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Support\Facades\Cache;

/**
 * Interoperability checks that protect the legacy in-place updater from a
 * concurrent updater-v2 authority.
 *
 * The v2 control plane must not acquire authority while a legacy SystemUpdate
 * is queued or running, nor while the legacy `system-update` cache lock is
 * held. These conditions are rechecked immediately before mutation because a
 * queued legacy job may dispatch at any moment.
 */
final class LegacyInterop
{
    /**
     * Assert no legacy SystemUpdate is queued or in flight.
     *
     * @throws ControlPlaneException When an active legacy update exists.
     */
    public function assertNoActiveLegacyWork(): void
    {
        $active = $this->legacyActiveStatuses();
        $running = SystemUpdate::query()->whereIn('status', $active)->exists();

        if ($running) {
            throw new ControlPlaneException('A legacy SystemUpdate is queued or running; updater-v2 authority refused.');
        }
    }

    /**
     * Probe whether the legacy cache lock is currently held. The probe acquires
     * the lock non-blocking and releases it immediately on success, so a free
     * lock is not disturbed. Returns true when another holder owns it.
     */
    public function legacyLockHeld(): bool
    {
        $lock = $this->legacyLock();

        if ($lock->get()) {
            $lock->release();

            return false;
        }

        return true;
    }

    /**
     * Assert the legacy cache lock is free.
     *
     * @throws ControlPlaneException When the legacy lock is held.
     */
    public function assertLegacyLockFree(): void
    {
        if ($this->legacyLockHeld()) {
            throw new ControlPlaneException('The legacy updater cache lock is held; updater-v2 authority refused.');
        }
    }

    /**
     * Assert the legacy updater is idle: no active work and no held lock.
     */
    public function assertLegacyIdle(): void
    {
        $this->assertNoActiveLegacyWork();
        $this->assertLegacyLockFree();
    }

    private function legacyLock(): Lock
    {
        $name = (string) config('updater.v2.legacy_cache_lock', 'system-update');

        return Cache::lock($name, 1);
    }

    /**
     * @return array<int, string>
     */
    private function legacyActiveStatuses(): array
    {
        /** @var array<int, string> $configured */
        $configured = config('updater.v2.legacy_active_statuses', []);

        return $configured !== [] ? array_values($configured) : [
            'queued', 'downloading', 'verifying', 'backing_up', 'installing', 'smoke_testing',
        ];
    }
}
