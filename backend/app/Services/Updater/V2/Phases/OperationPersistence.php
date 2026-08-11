<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\PathValidator;
use App\Services\Updater\V2\RecoveryMarker;
use App\Services\Updater\V2\SchemaLifecycle;
use App\Services\Updater\V2\SchemaMigrationState;
use App\Services\Updater\V2\SchemaRecoveryRequired;
use Illuminate\Support\Facades\DB;

/**
 * DB + journal persistence for updater-v2 operations.
 *
 * Stateless: no locks, no mutation-window state, no live-tree mutation. The
 * coordinator invokes these from inside the held-lock window; row locking
 * happens per transaction via lockRow().
 *
 * Journal-ordering contract (do not change): persistSchemaState() appends the
 * journal phase AFTER the row transaction commits. THE ROW IS AUTHORITATIVE —
 * readers must cross-check manifest['schema_migration_state'], never gate on
 * hasPhase() alone.
 */
final class OperationPersistence
{
    public function __construct(
        private readonly Journal $journal,
        private readonly RecoveryMarker $recovery,
        private readonly ControlRoot $controlRoot,
        private readonly PathValidator $paths,
    ) {}

    public function loadRow(int $updateId): SystemUpdate
    {
        $row = SystemUpdate::query()->find($updateId);
        if ($row === null) {
            throw new ControlPlaneException("SystemUpdate row {$updateId} not found.");
        }

        return $row;
    }

    public function isRecoveryMarkerSet(string $operationId): bool
    {
        return $this->recovery->isRequired($operationId);
    }

    /**
     * @param  array<string, mixed>  $manifest
     * @return array<string, mixed>
     */
    public function requireIdentity(array $manifest, string $key, SystemUpdate $update, string $operationId): array
    {
        $identity = $manifest[$key] ?? null;
        if (! is_array($identity) || $identity === []) {
            $this->enterRecoveryForMissingIdentity($update, $operationId, $key);
            throw new ControlPlaneException("{$key} is mandatory; entered recovery.");
        }
        IdentityAssertions::assertFullIdentityRecord($identity, $key);

        return $identity;
    }

    public function enterRecoveryForMissingIdentity(SystemUpdate $update, string $operationId, string $key): void
    {
        $this->markRecoveryRow($update, $operationId, 'missing_identity', $key.' is mandatory at this lifecycle point');
    }

    /**
     * Deterministic finalization: row status + AWAITING journal together so
     * final-row faults cannot leave row/journal asymmetric.
     *
     * @param  array<string, mixed>|null  $manifest
     */
    public function finalizeAwaitingStart(
        SystemUpdate $update,
        string $operationId,
        string $status,
        string $phase,
        ?array $manifest,
        string $buildId,
    ): void {
        FaultInjection::maybeThrow('before_final_row:'.$status);
        $fill = ['status' => $status];
        if ($manifest !== null) {
            $fill['manifest'] = $manifest;
        }
        $update->forceFill($fill)->save();
        FaultInjection::maybeThrow('after_final_row:'.$status);

        if (! $this->journal->hasPhase($operationId, $phase)) {
            $this->journal->append($operationId, $phase, ['build_id' => $buildId]);
        }
        $update->appendLog('Frontend operation advanced to '.$status.'.', [
            'operation_id' => $operationId,
            'build_id' => $buildId,
        ]);
    }

    public function lockRow(int $updateId): SystemUpdate
    {
        $row = SystemUpdate::query()->whereKey($updateId)->lockForUpdate()->first();
        if ($row === null) {
            throw new ControlPlaneException("SystemUpdate row {$updateId} not found.");
        }

        return $row;
    }

    /**
     * @param  array<string, mixed>  $context
     */
    public function markRecoveryRow(SystemUpdate $update, string $operationId, string $reason, string $detail, array $context = []): void
    {
        $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED, ['reason' => $reason, 'detail' => $detail, 'context' => $context]);

        // External marker — best effort; failure must not prevent DB row persistence.
        try {
            $this->recovery->markRequired($operationId, array_merge(['reason' => $reason, 'detail' => $detail], $context));
        } catch (\Throwable) {
            // Marker write failed; the DB row below is the surviving durable channel.
        }

        $update->forceFill([
            'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
            'error' => $reason.': '.$detail,
        ])->save();
    }

    /** @return array<string, mixed>|null */
    public function journalPayload(string $operationId, string $phase): ?array
    {
        $payload = null;
        foreach ($this->journal->entries($operationId) as $entry) {
            if (($entry['phase'] ?? null) === $phase && is_array($entry['payload'] ?? null)) {
                $payload = $entry['payload'];
            }
        }

        return $payload;
    }

    /** @param array{legacy_read: bool, build_v1_read: bool, skipped: bool} $results */
    public function persistBackendProbeResults(int $updateId, array $results): void
    {
        DB::transaction(function () use ($updateId, $results): void {
            $update = $this->lockRow($updateId);
            $manifest = $this->manifest($update);
            $manifest['backend_probe_results'] = $results;
            $update->forceFill(['manifest' => $manifest])->save();
        });
    }

    public function persistSchemaState(int $updateId, SchemaMigrationState $state, string $phase): void
    {
        DB::transaction(function () use ($updateId, $state): void {
            $update = $this->lockRow($updateId);
            $manifest = $this->manifest($update);
            $manifest['schema_migration_state'] = $state->toArray();
            $update->forceFill(['manifest' => $manifest])->save();
        });
        // L2: The journal append runs OUTSIDE the row transaction. A crash
        // between the row commit and this append leaves schema_migration_state
        // in the row but no matching phase in the journal. THE ROW IS
        // AUTHORITATIVE — persistPreCutoverSchemaState and schemaState() both
        // read manifest['schema_migration_state'] first and short-circuit on
        // its presence. Future code MUST NOT gate on hasPhase() alone; always
        // cross-check the manifest. The inverse (journal appended, row write
        // rolled back) is impossible here because the append runs after commit.
        $operationId = $this->operationId($this->loadRow($updateId));
        if (! $this->journal->hasPhase($operationId, $phase)) {
            $this->journal->append($operationId, $phase, $state->toArray());
        }
    }

    /** @param array<string, mixed> $backend */
    public function persistPreCutoverSchemaState(
        SystemUpdate $update,
        SchemaLifecycle $schema,
        array $backend,
    ): SchemaMigrationState {
        $manifest = $this->manifest($update);
        $persisted = $manifest['schema_migration_state'] ?? null;
        if (is_array($persisted)) {
            return SchemaMigrationState::fromArray($persisted);
        }

        $state = $schema->recordPreCutoverBatch(
            ($backend['migrates'] ?? false) === true,
            is_array($backend['migration_inventory'] ?? null) ? $backend['migration_inventory'] : [],
        );
        $manifest['schema_migration_state'] = $state->toArray();
        $update->forceFill(['manifest' => $manifest])->save();

        return $state;
    }

    public function persistSchemaRecovery(int $updateId, SchemaRecoveryRequired $failure): void
    {
        DB::transaction(function () use ($updateId, $failure): void {
            $update = $this->lockRow($updateId);
            $this->markRecoveryRow(
                $update,
                $failure->operationId,
                $failure->reason,
                'Schema recovery requires operator intervention.',
                ['target_batch' => $failure->targetBatch],
            );
        });
    }

    public function persistRollbackWaitRow(int $updateId, string $error): string
    {
        return DB::transaction(function () use ($updateId, $error): string {
            $update = $this->lockRow($updateId);
            $update->forceFill([
                'status' => LifecycleStatus::AWAITING_ROLLBACK_STOP,
                'error' => $error,
            ])->save();

            return $this->operationId($update);
        });
    }

    /** @param array<string, mixed> $payload */
    public function appendRollbackWaitPhase(string $operationId, string $reason, array $payload = []): void
    {
        if (! $this->journal->hasPhase($operationId, JournalPhase::AWAITING_ROLLBACK_STOP)) {
            $this->journal->append(
                $operationId,
                JournalPhase::AWAITING_ROLLBACK_STOP,
                array_merge(['reason' => $reason], $payload),
            );
        }
    }

    public function reconcileRollbackWaitEvidence(int $updateId): void
    {
        $update = $this->loadRow($updateId);
        $operationId = $this->operationId($update);
        $hasPhase = $this->journal->hasPhase($operationId, JournalPhase::AWAITING_ROLLBACK_STOP);
        $isRollbackWait = (string) $update->status === LifecycleStatus::AWAITING_ROLLBACK_STOP;

        if ($isRollbackWait && ! $hasPhase) {
            $this->journal->append($operationId, JournalPhase::AWAITING_ROLLBACK_STOP, [
                'reason' => 'repaired_from_authoritative_row',
            ]);

            return;
        }

        if ($hasPhase && in_array((string) $update->status, [
            LifecycleStatus::AWAITING_NODE_RESTART,
            LifecycleStatus::AWAITING_FRONTEND_START,
            LifecycleStatus::SMOKE_TESTING,
        ], true)) {
            DB::transaction(function () use ($updateId): void {
                $row = $this->lockRow($updateId);
                $row->forceFill([
                    'status' => LifecycleStatus::AWAITING_ROLLBACK_STOP,
                    'error' => 'rollback_wait_reconciled_from_journal',
                ])->save();
            });
        }
    }

    public function writeCombinedReceipt(SystemUpdate $update, SchemaMigrationState $state): void
    {
        $manifest = $this->manifest($update);
        $operationId = $this->operationId($update);
        $frontend = is_array($manifest['frontend'] ?? null) ? $manifest['frontend'] : [];
        $backend = is_array($manifest['backend'] ?? null) ? $manifest['backend'] : [];
        $backendProbe = is_array($manifest['backend_probe_results'] ?? null)
            ? $manifest['backend_probe_results']
            : $this->journalPayload($operationId, JournalPhase::BACKEND_PROBED);
        $frontendVerification = is_array($manifest['verification'] ?? null)
            ? $manifest['verification']
            : null;
        // M1 test hook: one-shot fault that lets tests prove the pre-terminal
        // receipt write is best-effort without breaking the post-terminal
        // refresh. No-op in production.
        FaultInjection::maybeThrow('before_write_combined_receipt');
        $receipt = [
            'type' => 'provisional_combined_receipt',
            'operation_id' => $operationId,
            'frontend_commit' => $frontend['commit'] ?? null,
            'frontend_build_id' => $frontend['build_id'] ?? null,
            'frontend_identity_digest' => $manifest['stage_identity']['digest'] ?? null,
            'backend_commit' => $backend['commit'] ?? null,
            'backend_checksum' => $backend['checksum'] ?? null,
            'backend_version' => $backend['source_version'] ?? null,
            'backend_identity_digest' => $manifest['backend_activated_identity']['digest'] ?? null,
            'backend_snapshot_identity' => $manifest['backend_snapshot_identity'] ?? null,
            'frontend_snapshot_identity' => $manifest['prior_live_identity'] ?? null,
            'pre_cutover_migration_batch' => $state->preCutoverBatch,
            'applied_migration_inventory' => $state->appliedMigrations,
            'rollback_safe' => $backend['rollback_safe'] ?? false,
            'down_test_status' => $backend['down_test_status'] ?? 'author_attested',
            'journal_phases' => $this->journal->reconcile($operationId)['phases'] ?? [],
            'probe_results' => [
                'backend' => $backendProbe,
                'frontend' => $frontendVerification,
            ],
            'provisional' => true,
            'authenticated_by' => null,
        ];
        $receiptPath = $this->paths->joinContained(
            $this->controlRoot->configured(),
            'combined receipt',
            'recovery',
            $operationId.'-combined-receipt.json',
        );
        (new AtomicFile)->writeJson($receiptPath, $receipt, 0600);
        $manifest['provisional_receipt'] = $receipt;
        $manifest['provisional_receipt_path'] = $receiptPath;
        $update->forceFill(['manifest' => $manifest])->save();
    }

    /**
     * @return array<string, mixed>
     */
    private function manifest(SystemUpdate $update): array
    {
        $raw = $update->getAttribute('manifest');
        if (! is_array($raw)) {
            return [];
        }
        $out = [];
        foreach ($raw as $key => $value) {
            $out[(string) $key] = $value;
        }

        return $out;
    }

    private function operationId(SystemUpdate $update): string
    {
        return (string) ($this->manifest($update)['operation_id'] ?? '');
    }
}
