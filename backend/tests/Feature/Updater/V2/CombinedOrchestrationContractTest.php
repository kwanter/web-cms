<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\RecoveryMarker;
use App\Services\Updater\V2\SchemaLifecycle;
use App\Services\Updater\V2\SchemaMigrationState;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CombinedOrchestrationContractTest extends TestCase
{
    use RefreshDatabase;

    public function test_combined_statuses_are_threaded_through_lifecycle_lists(): void
    {
        foreach ([
            LifecycleStatus::STAGING_BACKEND,
            LifecycleStatus::ACTIVATING_BACKEND,
            LifecycleStatus::AWAITING_CUTOVER_NONCE,
            LifecycleStatus::AWAITING_NODE_RESTART,
        ] as $status) {
            $this->assertContains($status, LifecycleStatus::postClaimResumable());
            $this->assertNotContains($status, LifecycleStatus::terminal());
        }

        $this->assertContains(LifecycleStatus::AWAITING_CUTOVER_NONCE, LifecycleStatus::awaitingOperator());
        $this->assertContains(LifecycleStatus::AWAITING_NODE_RESTART, LifecycleStatus::awaitingOperator());
        $this->assertNotContains(LifecycleStatus::STAGING_BACKEND, LifecycleStatus::awaitingOperator());
        $this->assertNotContains(LifecycleStatus::ACTIVATING_BACKEND, LifecycleStatus::awaitingOperator());
    }

    public function test_combined_journal_phases_are_canonical_constants(): void
    {
        $this->assertSame('backend_moved_to_live', JournalPhase::BACKEND_MOVED_TO_LIVE);
        $this->assertSame('backend_post_swap_validated', JournalPhase::BACKEND_POST_SWAP_VALIDATED);
        $this->assertSame('backend_caches_regenerated', JournalPhase::BACKEND_CACHES_REGENERATED);
        $this->assertSame('backend_migrated', JournalPhase::BACKEND_MIGRATED);
        $this->assertSame('backend_probed', JournalPhase::BACKEND_PROBED);
        $this->assertSame('migration_batch_recorded', JournalPhase::MIGRATION_BATCH_RECORDED);
        $this->assertSame('migration_rolled_back', JournalPhase::MIGRATION_ROLLED_BACK);
    }

    public function test_resume_observes_existing_target_batch_without_rerunning_migrate(): void
    {
        $sandbox = sys_get_temp_dir().'/updater-v2-reconcile-'.bin2hex(random_bytes(4));
        $backend = $sandbox.'/backend';
        $control = $sandbox.'/control';
        mkdir($backend, 0700, true);
        file_put_contents($backend.'/artisan', '#!/usr/bin/env php');
        (new ControlRoot($control))->ensure();

        $commands = [];
        $service = new SchemaLifecycle(
            $backend,
            new RecoveryMarker(new ControlRoot($control), new AtomicFile),
            static function (array $command) use (&$commands): void {
                $commands[] = $command;
            },
        );
        $state = $service->recordPreCutoverBatch(true, [
            '2026_07_13_000001_first.php',
            '2026_07_13_000002_second.php',
        ]);
        DB::table('migrations')->insert([
            'migration' => '2026_07_13_000001_first',
            'batch' => $state->targetBatch,
        ]);

        $observed = $service->reconcileAppliedState($state);

        $this->assertSame(['2026_07_13_000001_first'], $observed->appliedMigrations);
        $this->assertSame([], $commands, 'Resume reconciliation must not rerun migrate.');

        $this->removeTree($sandbox);
    }

    public function test_resume_reconciliation_rejects_recorded_inventory_drift(): void
    {
        $sandbox = sys_get_temp_dir().'/updater-v2-reconcile-drift-'.bin2hex(random_bytes(4));
        $backend = $sandbox.'/backend';
        $control = $sandbox.'/control';
        mkdir($backend, 0700, true);
        file_put_contents($backend.'/artisan', '#!/usr/bin/env php');
        (new ControlRoot($control))->ensure();

        $service = new SchemaLifecycle(
            $backend,
            new RecoveryMarker(new ControlRoot($control), new AtomicFile),
            static function (): void {},
        );
        $preBatch = (int) (DB::table('migrations')->max('batch') ?? 0);
        $state = new SchemaMigrationState(
            true,
            $preBatch,
            $preBatch + 1,
            ['2026_07_13_000001_first'],
            ['2026_07_13_000001_first'],
        );
        DB::table('migrations')->insert([
            'migration' => '2026_07_13_000002_other',
            'batch' => $state->targetBatch,
        ]);

        try {
            $service->reconcileAppliedState($state);
            $this->fail('Expected persisted/live inventory drift rejection.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('differ', $exception->getMessage());
        } finally {
            $this->removeTree($sandbox);
        }
    }

    private function removeTree(string $path): void
    {
        if (! is_dir($path)) {
            return;
        }

        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST,
        );
        foreach ($iterator as $item) {
            $item->isDir() ? @rmdir($item->getPathname()) : @unlink($item->getPathname());
        }
        @rmdir($path);
    }
}
