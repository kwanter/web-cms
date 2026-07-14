<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\RollbackManager;
use App\Services\Updater\UpdaterException;
use App\Services\Updater\V2\ControlPlaneException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\TestCase;

/**
 * Legacy-v2 exclusion through real public services in both directions.
 * No configurable lock-name divergence; the single shared mutation lock is used.
 */
class LockBoundaryTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('lock');
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    public function test_dispatch_lock_does_not_block_facade_mutation(): void
    {
        $dispatch = Cache::lock('system-update-dispatch', 30);
        $this->assertTrue($dispatch->get());
        try {
            $update = $this->makeUpdate();
            $artifact = $this->buildArtifact('lock-stage');
            // Facade stage must succeed even with the dispatch lock held.
            $result = $this->makeOps()->stage($update->id, $artifact);
            $this->assertNotEmpty($result['operation_id']);
        } finally {
            $dispatch->release();
        }
    }

    public function test_held_mutation_lock_blocks_facade_stage(): void
    {
        $held = Cache::lock('system-update', 30);
        $this->assertTrue($held->get());
        try {
            $this->expectException(ControlPlaneException::class);
            $update = $this->makeUpdate();
            $artifact = $this->buildArtifact('lock-block');
            $this->makeOps()->stage($update->id, $artifact);
        } finally {
            $held->release();
        }
    }

    public function test_held_mutation_lock_blocks_legacy_rollback(): void
    {
        $held = Cache::lock('system-update', 30);
        $this->assertTrue($held->get());
        try {
            $this->expectException(UpdaterException::class);
            app(RollbackManager::class)->rollback(null);
        } finally {
            $held->release();
        }
    }

    public function test_single_mutation_lock_name_is_shared(): void
    {
        // The single configured name is the same for v2 and legacy.
        $this->assertSame(
            (string) config('updater.mutation_lock'),
            (string) config('updater.v2.mutation_legacy_lock'),
        );
        $this->assertSame(
            (string) config('updater.mutation_lock'),
            (string) config('updater.v2.legacy_cache_lock'),
        );
    }
}
