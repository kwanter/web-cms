<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

/**
 * Schema mutation primitive. The caller owns fixed locks, code-tree swaps,
 * receipt persistence, and durable SystemUpdate lifecycle state.
 */
final class SchemaLifecycle
{
    /** @var \Closure(array<int, string>, string): void */
    private readonly \Closure $runCommand;

    /**
     * @param  null|callable(array<int, string>, string): void  $runCommand
     */
    public function __construct(
        private readonly string $backendPath,
        private readonly RecoveryMarker $recovery,
        ?callable $runCommand = null,
    ) {
        $this->runCommand = $runCommand === null
            ? $this->defaultRunner(...)
            : \Closure::fromCallable($runCommand);
    }

    public static function fromConfig(): self
    {
        $paths = new PathValidator;
        $root = ControlRoot::fromConfig($paths);

        return new self(
            rtrim((string) config('updater.backend_path'), '/'),
            new RecoveryMarker($root, new AtomicFile),
        );
    }

    /**
     * Capture N and the canonical manifest inventory before migrate runs.
     *
     * @param  array<int, mixed>  $declaredInventory
     */
    public function recordPreCutoverBatch(bool $migrates, array $declaredInventory = []): SchemaMigrationState
    {
        if (! $migrates) {
            return new SchemaMigrationState(false, 0, 0);
        }

        $normalizedInventory = $this->normalizeInventory($declaredInventory, 'declared');
        if ($normalizedInventory === []) {
            throw new ControlPlaneException('Migrating backend requires a non-empty migration inventory.');
        }

        $preCutoverBatch = (int) (DB::table('migrations')->max('batch') ?? 0);

        return new SchemaMigrationState(
            true,
            $preCutoverBatch,
            $preCutoverBatch + 1,
            $normalizedInventory,
        );
    }

    /**
     * Enter maintenance, prove the new artisan can boot, migrate once, attest the
     * exact manifest inventory, then leave maintenance. Failures after rows were
     * applied roll back exactly batch N+1 while the new migration files are live.
     */
    public function migrate(
        string $operationId,
        SchemaMigrationState $state,
        bool $leaveMaintenance = true,
    ): SchemaMigrationState {
        if (! $state->migrates) {
            return $state;
        }

        $this->enterMaintenance($operationId, $state->targetBatch);
        $this->assertNewCodeBoots($operationId, $state->targetBatch);

        try {
            $this->runArtisan(['migrate', '--force']);
        } catch (\Throwable $migrationFailure) {
            $rawApplied = $this->rawAppliedMigrations($state->targetBatch);

            if ($rawApplied === []) {
                if ($migrationFailure instanceof SchemaCommandExecutionFailed) {
                    $this->escalateRecovery(
                        $operationId,
                        'new_code_boot_or_command_execution_failed',
                        $state->targetBatch,
                        $migrationFailure,
                    );
                }

                throw $migrationFailure instanceof ControlPlaneException
                    ? $migrationFailure
                    : new ControlPlaneException('Schema migration failed before applying rows.', 0, $migrationFailure);
            }

            try {
                $partial = $state->withAppliedMigrations($this->normalizeInventory($rawApplied, 'applied'));
                $this->rollbackExact($operationId, $partial);
            } catch (SchemaRecoveryRequired $recoveryFailure) {
                throw $recoveryFailure;
            } catch (\Throwable) {
                $this->rollbackTargetBatch($operationId, $state->targetBatch);
            }

            throw $migrationFailure instanceof ControlPlaneException
                ? $migrationFailure
                : new ControlPlaneException('Schema migration failed.', 0, $migrationFailure);
        }

        try {
            $migrated = $state->withAppliedMigrations($this->appliedMigrations($state->targetBatch));
        } catch (\Throwable $inventoryFailure) {
            if ($this->rawAppliedMigrations($state->targetBatch) !== []) {
                $this->rollbackTargetBatch($operationId, $state->targetBatch);
            }

            throw $inventoryFailure instanceof ControlPlaneException
                ? $inventoryFailure
                : new ControlPlaneException('Applied migration inventory is invalid.', 0, $inventoryFailure);
        }

        if ($migrated->declaredMigrations !== $migrated->appliedMigrations) {
            $this->rollbackExact($operationId, $migrated);

            throw new ControlPlaneException(
                'Applied migration inventory does not exactly match the declared manifest inventory.',
            );
        }

        if ($leaveMaintenance) {
            $this->leaveMaintenance($operationId, $state->targetBatch);
        }

        return $migrated;
    }

    /**
     * Reconstruct the live N+1 inventory without running migrate. The facade uses
     * this on same-operation resume before deciding whether migration may run.
     */
    public function reconcileAppliedState(SchemaMigrationState $state): SchemaMigrationState
    {
        if (! $state->migrates) {
            return $state;
        }

        $observed = $this->appliedMigrations($state->targetBatch);
        if ($state->hasAppliedMigrations() && $state->appliedMigrations !== $observed) {
            throw new ControlPlaneException('Recorded and live migration inventories differ during resume reconciliation.');
        }

        return $state->withAppliedMigrations($observed);
    }

    /**
     * Roll back exactly this operation's batch against the still-live new code.
     * No command runs when the manifest skipped migrations or no row was applied.
     */
    public function rollbackExact(string $operationId, SchemaMigrationState $state): void
    {
        if (! $state->migrates) {
            return;
        }

        $rawApplied = $this->rawAppliedMigrations($state->targetBatch);

        if ($rawApplied === []) {
            return;
        }

        try {
            $liveApplied = $this->normalizeInventory($rawApplied, 'applied');
        } catch (\Throwable) {
            // The exact target batch is still authoritative even when a corrupted
            // row name cannot be normalized. A successful exact rollback permits
            // the caller to restore code; rollbackTargetBatch escalates failures.
            $this->rollbackTargetBatch($operationId, $state->targetBatch);

            return;
        }

        if ($state->hasAppliedMigrations() && $state->appliedMigrations !== $liveApplied) {
            $this->escalateRecovery(
                $operationId,
                'migration_inventory_drift',
                $state->targetBatch,
                new ControlPlaneException('Recorded and live migration inventories differ.'),
            );
        }

        $this->rollbackTargetBatch($operationId, $state->targetBatch);
    }

    public function enterMaintenance(string $operationId, int $targetBatch): void
    {
        try {
            // Fixup 07#5: test-only fault before artisan down. Outside testing
            // this hook is unarmed/no-op; tests prove maintenance-entry failure
            // cannot persist rollback-wait row/journal evidence.
            FaultInjection::maybeThrow('before_schema_enter_maintenance');
            $this->runArtisan(['down']);
        } catch (\Throwable $downFailure) {
            $this->escalateRecovery(
                $operationId,
                'maintenance_entry_failed',
                $targetBatch,
                $downFailure,
            );
        }
    }

    public function leaveMaintenance(string $operationId, int $targetBatch): void
    {
        try {
            $this->runArtisan(['up']);
        } catch (\Throwable $upFailure) {
            $this->escalateRecovery(
                $operationId,
                'maintenance_exit_failed',
                $targetBatch,
                $upFailure,
            );
        }
    }

    private function assertNewCodeBoots(string $operationId, int $targetBatch): void
    {
        try {
            $this->runArtisan(['--version']);
        } catch (\Throwable $bootFailure) {
            $this->escalateRecovery(
                $operationId,
                'new_code_boot_failed',
                $targetBatch,
                $bootFailure,
            );
        }
    }

    private function rollbackTargetBatch(string $operationId, int $targetBatch): void
    {
        $this->enterMaintenance($operationId, $targetBatch);

        try {
            $this->runArtisan(['migrate:rollback', '--batch='.$targetBatch, '--force']);

            if ($this->rawAppliedMigrations($targetBatch) !== []) {
                throw new ControlPlaneException('Target migration batch remains after rollback.');
            }
        } catch (\Throwable $rollbackFailure) {
            $this->escalateRecovery(
                $operationId,
                'schema_rollback_failed',
                $targetBatch,
                $rollbackFailure,
            );
        }

    }

    /** @return array<int, string> */
    private function appliedMigrations(int $targetBatch): array
    {
        return $this->normalizeInventory($this->rawAppliedMigrations($targetBatch), 'applied');
    }

    /** @return array<int, string> */
    private function rawAppliedMigrations(int $targetBatch): array
    {
        return DB::table('migrations')
            ->where('batch', $targetBatch)
            ->pluck('migration')
            ->map(static fn (mixed $migration): string => (string) $migration)
            ->all();
    }

    /**
     * Normalize a manifest path or migrations-table name to Laravel's canonical
     * basename without one optional .php suffix. Duplicate canonical names are
     * ambiguous and rejected instead of silently collapsed.
     *
     * @param  array<int, mixed>  $inventory
     * @return array<int, string>
     */
    private function normalizeInventory(array $inventory, string $source): array
    {
        $normalized = [];

        foreach ($inventory as $entry) {
            if (! is_string($entry) || $entry === '' || str_contains($entry, "\0")) {
                throw new ControlPlaneException("{$source} migration inventory contains an invalid entry.");
            }

            if (str_starts_with($entry, '/') || str_contains($entry, '\\')) {
                throw new ControlPlaneException("{$source} migration inventory contains an unsafe path.");
            }

            $segments = explode('/', $entry);
            if (in_array('', $segments, true) || in_array('.', $segments, true) || in_array('..', $segments, true)) {
                throw new ControlPlaneException("{$source} migration inventory contains an unsafe path.");
            }

            $name = end($segments);
            if (str_ends_with($name, '.php')) {
                $name = substr($name, 0, -4);
            }

            if ($name === '' || ! preg_match('/^[A-Za-z0-9][A-Za-z0-9_]*$/', $name)) {
                throw new ControlPlaneException("{$source} migration inventory contains an invalid filename.");
            }

            if (isset($normalized[$name])) {
                throw new ControlPlaneException(
                    "{$source} migration inventory contains duplicate normalized name: {$name}.",
                );
            }

            $normalized[$name] = true;
        }

        $names = array_keys($normalized);
        sort($names, SORT_STRING);

        return $names;
    }

    /** @param  array<int, string>  $arguments */
    private function runArtisan(array $arguments): void
    {
        $artisan = $this->backendPath.'/artisan';

        if (! is_file($artisan)) {
            throw new SchemaCommandExecutionFailed($arguments[0] ?? 'artisan');
        }

        ($this->runCommand)(['php', $artisan, ...$arguments], $this->backendPath);
    }

    private function escalateRecovery(
        string $operationId,
        string $reason,
        int $targetBatch,
        \Throwable $failure,
    ): never {
        $maintenanceState = is_file($this->backendPath.'/storage/framework/down') ? 'down' : 'unknown';

        $this->recovery->markRequired($operationId, [
            'reason' => $reason,
            'target_batch' => $targetBatch,
            'maintenance_state' => $maintenanceState,
            'laravel_left_down' => $maintenanceState === 'down',
        ]);

        throw new SchemaRecoveryRequired($operationId, $reason, $targetBatch, $failure);
    }

    /** @param  array<int, string>  $command */
    private function defaultRunner(array $command, string $cwd): void
    {
        $action = $command[2] ?? 'artisan';

        try {
            $process = new Process(
                $command,
                $cwd,
                null,
                null,
                (int) config('updater.process_timeout', 600),
            );
            $process->run();
        } catch (\Throwable $failure) {
            throw new SchemaCommandExecutionFailed($action, $failure);
        }

        if (! $process->isSuccessful()) {
            if ($action === 'migrate') {
                throw new ControlPlaneException('Schema migration command failed.');
            }

            throw new SchemaCommandExecutionFailed($action);
        }
    }
}
