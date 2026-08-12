<?php

declare(strict_types=1);

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use App\Services\Updater\ReleaseInstaller;
use App\Services\Updater\RollbackManager;
use App\Services\Updater\UpdaterException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The legacy (V1) in-place install/rollback path must fail closed once the
 * operator enables the V2 control plane or explicitly retires the legacy path.
 * The two-phase frontend path is NOT gated — it is the V2 path.
 */
class LegacyRetirementGateTest extends TestCase
{
    use RefreshDatabase;

    private function legacyUpdate(): SystemUpdate
    {
        return SystemUpdate::create([
            'version' => '1.0.0',
            'status' => 'queued',
            'channel' => 'stable',
            'started_at' => now(),
        ]);
    }

    public function test_legacy_install_fails_closed_when_v2_enabled(): void
    {
        config(['updater.enabled' => true, 'updater.v2_enabled' => true]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Legacy in-place installation is retired');

        app(ReleaseInstaller::class)->install($this->legacyUpdate(), '/tmp/nonexistent.tar.gz');
    }

    public function test_legacy_install_fails_closed_when_legacy_disabled(): void
    {
        config(['updater.enabled' => true, 'updater.legacy_enabled' => false]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Legacy in-place installation is retired');

        app(ReleaseInstaller::class)->install($this->legacyUpdate(), '/tmp/nonexistent.tar.gz');
    }

    public function test_legacy_rollback_fails_closed_when_v2_enabled(): void
    {
        config(['updater.v2_enabled' => true]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Legacy in-place rollback is retired');

        app(RollbackManager::class)->rollback();
    }

    public function test_legacy_rollback_fails_closed_when_legacy_disabled(): void
    {
        config(['updater.legacy_enabled' => false]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Legacy in-place rollback is retired');

        app(RollbackManager::class)->rollback();
    }
}
