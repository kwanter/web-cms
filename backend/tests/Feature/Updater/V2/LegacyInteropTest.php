<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\LegacyInterop;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class LegacyInteropTest extends TestCase
{
    use RefreshDatabase;

    public function test_assert_no_active_legacy_work_passes_when_idle(): void
    {
        (new LegacyInterop)->assertNoActiveLegacyWork();
        $this->addToAssertionCount(1);
    }

    public function test_assert_no_active_legacy_work_blocks_when_an_update_is_running(): void
    {
        SystemUpdate::create(['status' => 'installing', 'channel' => 'stable']);

        $this->expectException(ControlPlaneException::class);
        (new LegacyInterop)->assertNoActiveLegacyWork();
    }

    public function test_assert_no_active_legacy_work_ignores_terminal_legacy_work(): void
    {
        SystemUpdate::create(['status' => 'completed', 'channel' => 'stable']);
        SystemUpdate::create(['status' => 'failed', 'channel' => 'stable']);

        (new LegacyInterop)->assertNoActiveLegacyWork();
        $this->addToAssertionCount(1);
    }

    public function test_assert_legacy_lock_free_blocks_when_legacy_lock_is_held(): void
    {
        $held = Cache::lock('system-update', 60);
        $held->get();

        try {
            $this->expectException(ControlPlaneException::class);
            (new LegacyInterop)->assertLegacyLockFree();
        } finally {
            $held->release();
        }
    }

    public function test_assert_legacy_idle_passes_when_no_work_and_no_lock(): void
    {
        (new LegacyInterop)->assertLegacyIdle();
        $this->addToAssertionCount(1);
    }
}
