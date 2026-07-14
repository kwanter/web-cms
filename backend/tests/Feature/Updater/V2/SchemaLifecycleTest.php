<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\RecoveryMarker;
use App\Services\Updater\V2\SchemaCommandExecutionFailed;
use App\Services\Updater\V2\SchemaLifecycle;
use App\Services\Updater\V2\SchemaMigrationState;
use App\Services\Updater\V2\SchemaRecoveryRequired;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SchemaLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private string $sandbox;

    private string $backend;

    private string $control;

    /** @var array<int, array<int, string>> */
    private array $commands = [];

    protected function setUp(): void
    {
        parent::setUp();

        $this->sandbox = sys_get_temp_dir().'/updater-v2-schema-'.bin2hex(random_bytes(4));
        $this->backend = $this->sandbox.'/backend';
        $this->control = $this->sandbox.'/control';
        mkdir($this->backend, 0700, true);
        file_put_contents($this->backend.'/artisan', '#!/usr/bin/env php');
        (new ControlRoot($this->control))->ensure();
    }

    protected function tearDown(): void
    {
        $this->removeTree($this->sandbox);
        parent::tearDown();
    }

    public function test_records_pre_cutover_batch_before_migrate_and_captures_applied_inventory(): void
    {
        $preBatch = $this->currentBatch();
        $service = $this->makeService(function (array $command) use ($preBatch): void {
            if (in_array('migrate', $command, true)) {
                DB::table('migrations')->insert([
                    ['migration' => '2026_07_13_000001_add_alpha', 'batch' => $preBatch + 1],
                    ['migration' => '2026_07_13_000002_add_beta', 'batch' => $preBatch + 1],
                ]);
            }
        });

        $pending = $service->recordPreCutoverBatch(true, [
            'database/migrations/2026_07_13_000002_add_beta.php',
            '2026_07_13_000001_add_alpha',
        ]);
        $result = $service->migrate('op-success', $pending);

        $this->assertSame($preBatch, $pending->preCutoverBatch);
        $this->assertSame($preBatch + 1, $pending->targetBatch);
        $this->assertSame($preBatch, $result->preCutoverBatch);
        $this->assertSame($preBatch + 1, $result->targetBatch);
        $this->assertSame([
            '2026_07_13_000001_add_alpha',
            '2026_07_13_000002_add_beta',
        ], $result->declaredMigrations);
        $this->assertSame($result->declaredMigrations, $result->appliedMigrations);
        $this->assertEquals($result, SchemaMigrationState::fromArray($result->toArray()));
        $this->assertSame(['down', '--version', 'migrate', 'up'], $this->artisanActions());
        $this->assertContains('--force', $this->commands[2]);
    }

    public function test_partial_migrate_rolls_back_exact_target_batch_and_preserves_prior_batch(): void
    {
        $preBatch = $this->currentBatch();
        DB::table('migrations')->insert([
            'migration' => '2026_07_12_000000_prior_release',
            'batch' => $preBatch,
        ]);

        $service = $this->makeService(function (array $command) use ($preBatch): void {
            if (in_array('migrate', $command, true)) {
                DB::table('migrations')->insert([
                    ['migration' => '2026_07_13_000001_partial_one', 'batch' => $preBatch + 1],
                    ['migration' => '2026_07_13_000002_partial_two', 'batch' => $preBatch + 1],
                ]);

                throw new ControlPlaneException('Injected mid-batch migration failure.');
            }

            if (in_array('migrate:rollback', $command, true)) {
                DB::table('migrations')->where('batch', $preBatch + 1)->delete();
            }
        });

        $pending = $service->recordPreCutoverBatch(true, [
            '2026_07_13_000001_partial_one.php',
            '2026_07_13_000002_partial_two.php',
            '2026_07_13_000003_partial_three.php',
        ]);

        try {
            $service->migrate('op-partial', $pending);
            $this->fail('Expected migrate failure.');
        } catch (ControlPlaneException $exception) {
            $this->assertNotInstanceOf(SchemaRecoveryRequired::class, $exception);
            $this->assertSame('Injected mid-batch migration failure.', $exception->getMessage());
        }

        $this->assertDatabaseHas('migrations', [
            'migration' => '2026_07_12_000000_prior_release',
            'batch' => $preBatch,
        ]);
        $this->assertSame(0, DB::table('migrations')->where('batch', $preBatch + 1)->count());
        $this->assertSame(['down', '--version', 'migrate', 'down', 'migrate:rollback'], $this->artisanActions());
        $rollback = $this->commands[4];
        $this->assertContains('--batch='.($preBatch + 1), $rollback);
        $this->assertFalse((bool) array_filter($rollback, static fn (string $argument): bool => str_starts_with($argument, '--step')));
    }

    public function test_extra_applied_inventory_rolls_back_exact_batch_and_fails(): void
    {
        $preBatch = $this->currentBatch();
        $service = $this->makeService(function (array $command) use ($preBatch): void {
            if (in_array('migrate', $command, true)) {
                DB::table('migrations')->insert([
                    ['migration' => '2026_07_13_000001_expected', 'batch' => $preBatch + 1],
                    ['migration' => '2026_07_13_000002_extra', 'batch' => $preBatch + 1],
                ]);
            }

            if (in_array('migrate:rollback', $command, true)) {
                DB::table('migrations')->where('batch', $preBatch + 1)->delete();
            }
        });
        $state = $service->recordPreCutoverBatch(true, ['2026_07_13_000001_expected.php']);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('does not exactly match');

        try {
            $service->migrate('op-extra', $state);
        } finally {
            $this->assertSame(0, DB::table('migrations')->where('batch', $preBatch + 1)->count());
            $this->assertContains('--batch='.($preBatch + 1), $this->commands[4]);
        }
    }

    public function test_missing_applied_inventory_rolls_back_exact_batch_and_fails(): void
    {
        $preBatch = $this->currentBatch();
        $service = $this->makeService(function (array $command) use ($preBatch): void {
            if (in_array('migrate', $command, true)) {
                DB::table('migrations')->insert([
                    'migration' => '2026_07_13_000001_first',
                    'batch' => $preBatch + 1,
                ]);
            }

            if (in_array('migrate:rollback', $command, true)) {
                DB::table('migrations')->where('batch', $preBatch + 1)->delete();
            }
        });
        $state = $service->recordPreCutoverBatch(true, [
            '2026_07_13_000001_first.php',
            '2026_07_13_000002_missing.php',
        ]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('does not exactly match');

        try {
            $service->migrate('op-missing', $state);
        } finally {
            $this->assertSame(0, DB::table('migrations')->where('batch', $preBatch + 1)->count());
            $this->assertContains('--batch='.($preBatch + 1), $this->commands[4]);
        }
    }

    public function test_declared_inventory_rejects_unsafe_and_duplicate_normalized_names(): void
    {
        $service = $this->makeService();

        foreach ([
            ['../2026_07_13_000001_bad.php'],
            ['/absolute/2026_07_13_000001_bad.php'],
            ['database\\migrations\\2026_07_13_000001_bad.php'],
            ['database/migrations/2026_07_13_000001_same.php', '2026_07_13_000001_same'],
        ] as $inventory) {
            try {
                $service->recordPreCutoverBatch(true, $inventory);
                $this->fail('Expected unsafe or duplicate inventory rejection.');
            } catch (ControlPlaneException) {
                $this->assertSame([], $this->commands);
            }
        }
    }

    public function test_migrates_false_skips_all_schema_commands(): void
    {
        $service = $this->makeService();
        $state = $service->recordPreCutoverBatch(false);

        $result = $service->migrate('op-skipped', $state);
        $service->rollbackExact('op-skipped', $result);

        $this->assertFalse($result->migrates);
        $this->assertSame([], $result->appliedMigrations);
        $this->assertSame([], $this->commands);
    }

    public function test_zero_live_rows_skips_rollback_even_when_recorded_inventory_is_stale(): void
    {
        $service = $this->makeService();
        $preBatch = $this->currentBatch();
        $staleState = new SchemaMigrationState(
            true,
            $preBatch,
            $preBatch + 1,
            ['2026_07_13_000001_already_removed'],
        );

        $service->rollbackExact('op-zero', $staleState);

        $this->assertSame([], $this->commands);
    }

    public function test_ordinary_migrate_failure_before_any_row_does_not_require_recovery(): void
    {
        $service = $this->makeService(function (array $command): void {
            if (in_array('migrate', $command, true)) {
                throw new ControlPlaneException('Ordinary migration failure.');
            }
        });
        $state = $service->recordPreCutoverBatch(true, ['2026_07_13_000001_expected.php']);

        try {
            $service->migrate('op-zero-apply', $state);
            $this->fail('Expected ordinary migrate failure.');
        } catch (ControlPlaneException $exception) {
            $this->assertNotInstanceOf(SchemaRecoveryRequired::class, $exception);
            $this->assertSame('Ordinary migration failure.', $exception->getMessage());
        }

        $this->assertSame(['down', '--version', 'migrate'], $this->artisanActions());
        $this->assertNull($this->recoveryMarker()->status('op-zero-apply'));
    }

    public function test_new_code_boot_failure_requires_recovery_before_migrate(): void
    {
        $service = $this->makeService(function (array $command): void {
            if (in_array('--version', $command, true)) {
                throw new ControlPlaneException('New code cannot boot.');
            }
        });
        $state = $service->recordPreCutoverBatch(true, ['2026_07_13_000001_expected.php']);

        try {
            $service->migrate('op-boot-failure', $state);
            $this->fail('Expected recovery escalation.');
        } catch (SchemaRecoveryRequired $exception) {
            $this->assertSame('new_code_boot_failed', $exception->reason);
        }

        $this->assertSame(['down', '--version'], $this->artisanActions());
        $this->assertSame(
            'new_code_boot_failed',
            $this->recoveryMarker()->status('op-boot-failure')['context']['reason'] ?? null,
        );
    }

    public function test_migrate_execution_failure_before_any_row_requires_recovery(): void
    {
        $service = $this->makeService(function (array $command): void {
            if (in_array('migrate', $command, true)) {
                throw new SchemaCommandExecutionFailed('migrate');
            }
        });
        $state = $service->recordPreCutoverBatch(true, ['2026_07_13_000001_expected.php']);

        try {
            $service->migrate('op-exec-failure', $state);
            $this->fail('Expected recovery escalation.');
        } catch (SchemaRecoveryRequired $exception) {
            $this->assertSame('new_code_boot_or_command_execution_failed', $exception->reason);
        }

        $this->assertSame(['down', '--version', 'migrate'], $this->artisanActions());
        $this->assertSame(
            'new_code_boot_or_command_execution_failed',
            $this->recoveryMarker()->status('op-exec-failure')['context']['reason'] ?? null,
        );
    }

    public function test_down_failure_writes_recovery_marker_and_throws_typed_exception(): void
    {
        $service = $this->makeService(function (array $command): void {
            if (in_array('down', $command, true)) {
                throw new ControlPlaneException('secret process output must not be persisted');
            }
        });
        $state = $service->recordPreCutoverBatch(true, ['2026_07_13_000001_expected.php']);

        try {
            $service->migrate('op-down-failure', $state);
            $this->fail('Expected recovery escalation.');
        } catch (SchemaRecoveryRequired $exception) {
            $this->assertSame('maintenance_entry_failed', $exception->reason);
            $this->assertSame('op-down-failure', $exception->operationId);
            $this->assertStringNotContainsString('secret process output', $exception->getMessage());
        }

        $marker = $this->recoveryMarker()->status('op-down-failure');
        $this->assertSame('recovery_required', $marker['status'] ?? null);
        $this->assertSame('maintenance_entry_failed', $marker['context']['reason'] ?? null);
        $this->assertSame('unknown', $marker['context']['maintenance_state'] ?? null);
        $this->assertFalse($marker['context']['laravel_left_down'] ?? true);
        $this->assertArrayNotHasKey('error', $marker['context'] ?? []);
        $this->assertSame(['down'], $this->artisanActions());
    }

    public function test_maintenance_exit_failure_escalates_after_successful_migrate(): void
    {
        $preBatch = $this->currentBatch();
        $service = $this->makeService(function (array $command) use ($preBatch): void {
            if (in_array('migrate', $command, true)) {
                DB::table('migrations')->insert([
                    'migration' => '2026_07_13_000001_new_schema',
                    'batch' => $preBatch + 1,
                ]);
            }

            if (in_array('up', $command, true)) {
                throw new ControlPlaneException('Laravel cannot leave maintenance.');
            }
        });
        $state = $service->recordPreCutoverBatch(true, ['2026_07_13_000001_new_schema.php']);

        try {
            $service->migrate('op-up-failure', $state);
            $this->fail('Expected recovery escalation.');
        } catch (SchemaRecoveryRequired $exception) {
            $this->assertSame('maintenance_exit_failed', $exception->reason);
        }

        $this->assertSame(['down', '--version', 'migrate', 'up'], $this->artisanActions());
        $this->assertSame('recovery_required', $this->recoveryMarker()->status('op-up-failure')['status'] ?? null);
    }

    public function test_unsafe_live_inventory_rolls_back_exact_batch_and_allows_code_restore(): void
    {
        $preBatch = $this->currentBatch();
        DB::table('migrations')->insert([
            'migration' => '../2026_07_13_000001_unsafe',
            'batch' => $preBatch + 1,
        ]);
        $service = $this->makeService(function (array $command) use ($preBatch): void {
            if (in_array('migrate:rollback', $command, true)) {
                DB::table('migrations')->where('batch', $preBatch + 1)->delete();
            }
        });
        $recorded = new SchemaMigrationState(
            true,
            $preBatch,
            $preBatch + 1,
            ['2026_07_13_000001_expected'],
            ['2026_07_13_000001_expected'],
        );

        $service->rollbackExact('op-unsafe-live', $recorded);

        $this->assertSame(0, DB::table('migrations')->where('batch', $preBatch + 1)->count());
        $this->assertContains('--batch='.($preBatch + 1), $this->commands[1]);
    }

    public function test_recorded_and_live_inventory_drift_escalates_without_rollback(): void
    {
        $preBatch = $this->currentBatch();
        DB::table('migrations')->insert([
            'migration' => '2026_07_13_000002_unexpected',
            'batch' => $preBatch + 1,
        ]);
        $service = $this->makeService();
        $recorded = new SchemaMigrationState(
            true,
            $preBatch,
            $preBatch + 1,
            ['2026_07_13_000001_expected'],
            ['2026_07_13_000001_expected'],
        );

        try {
            $service->rollbackExact('op-drift', $recorded);
            $this->fail('Expected recovery escalation.');
        } catch (SchemaRecoveryRequired $exception) {
            $this->assertSame('migration_inventory_drift', $exception->reason);
        }

        $this->assertSame([], $this->commands);
        $this->assertSame('recovery_required', $this->recoveryMarker()->status('op-drift')['status'] ?? null);
    }

    public function test_rollback_failure_escalates_recovery_and_never_runs_up(): void
    {
        $preBatch = $this->currentBatch();
        $service = $this->makeService(function (array $command) use ($preBatch): void {
            if (in_array('migrate', $command, true)) {
                DB::table('migrations')->insert([
                    'migration' => '2026_07_13_000001_new_schema',
                    'batch' => $preBatch + 1,
                ]);

                return;
            }

            if (in_array('migrate:rollback', $command, true)) {
                throw new ControlPlaneException('New code cannot boot.');
            }
        });
        $state = $service->recordPreCutoverBatch(true, ['2026_07_13_000001_new_schema.php']);
        $migrated = $service->migrate('op-rollback-failure', $state);

        try {
            $service->rollbackExact('op-rollback-failure', $migrated);
            $this->fail('Expected recovery escalation.');
        } catch (SchemaRecoveryRequired $exception) {
            $this->assertSame('schema_rollback_failed', $exception->reason);
        }

        $this->assertDatabaseHas('migrations', [
            'migration' => '2026_07_13_000001_new_schema',
            'batch' => $preBatch + 1,
        ]);
        $this->assertSame(['down', '--version', 'migrate', 'up', 'down', 'migrate:rollback'], $this->artisanActions());
        $this->assertSame('recovery_required', $this->recoveryMarker()->status('op-rollback-failure')['status'] ?? null);
    }

    /**
     * @param  null|callable(array<int, string>, string): void  $behavior
     */
    private function makeService(?callable $behavior = null): SchemaLifecycle
    {
        return new SchemaLifecycle(
            $this->backend,
            $this->recoveryMarker(),
            function (array $command, string $cwd) use ($behavior): void {
                $this->commands[] = $command;
                $this->assertSame($this->backend, $cwd);
                if ($behavior !== null) {
                    $behavior($command, $cwd);
                }
            },
        );
    }

    private function recoveryMarker(): RecoveryMarker
    {
        return new RecoveryMarker(new ControlRoot($this->control), new AtomicFile);
    }

    private function currentBatch(): int
    {
        return (int) (DB::table('migrations')->max('batch') ?? 0);
    }

    /** @return array<int, string> */
    private function artisanActions(): array
    {
        return array_map(static fn (array $command): string => $command[2], $this->commands);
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
