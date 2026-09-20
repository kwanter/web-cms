<?php

declare(strict_types=1);

namespace WebCms\Updater\V2\Phases;

use Illuminate\Support\Facades\DB;
use WebCms\Updater\Contracts\SystemUpdateRecord;
use WebCms\Updater\Contracts\SystemUpdateRepository;
use WebCms\Updater\V2\AtomicFile;
use WebCms\Updater\V2\ControlPlaneException;
use WebCms\Updater\V2\ControlRoot;
use WebCms\Updater\V2\FaultInjection;
use WebCms\Updater\V2\Journal;
use WebCms\Updater\V2\JournalPhase;
use WebCms\Updater\V2\LifecycleStatus;
use WebCms\Updater\V2\PathValidator;
use WebCms\Updater\V2\RecoveryMarker;
use WebCms\Updater\V2\SchemaLifecycle;
use WebCms\Updater\V2\SchemaMigrationState;
use WebCms\Updater\V2\SchemaRecoveryRequired;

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
        private readonly SystemUpdateRepository $rows,
        private readonly ManifestReader $reader = new ManifestReader,
    ) {}

    public function loadRow(int $updateId): SystemUpdateRecord
    {
        $row = $this->rows->find($updateId);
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
    public function requireIdentity(array $manifest, string $key, SystemUpdateRecord $update, string $operationId): array
    {
        $identity = $manifest[$key] ?? null;
        if (! is_array($identity) || $identity === []) {
            $this->enterRecoveryForMissingIdentity($update, $operationId, $key);
            throw new ControlPlaneException("{$key} is mandatory; entered recovery.");
        }
        IdentityAssertions::assertFullIdentityRecord($identity, $key);

        return $identity;
    }

    public function enterRecoveryForMissingIdentity(SystemUpdateRecord $update, string $operationId, string $key): void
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
        SystemUpdateRecord $update,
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
        $update->persist($fill);
        FaultInjection::maybeThrow('after_final_row:'.$status);

        if (! $this->journal->hasPhase($operationId, $phase)) {
            $this->journal->append($operationId, $phase, ['build_id' => $buildId]);
        }
        $update->appendLog('Frontend operation advanced to '.$status.'.', [
            'operation_id' => $operationId,
            'build_id' => $buildId,
        ]);
    }

    public function lockRow(int $updateId): SystemUpdateRecord
    {
        $row = $this->rows->lockForUpdate($updateId);
        if ($row === null) {
            throw new ControlPlaneException("SystemUpdate row {$updateId} not found.");
        }

        return $row;
    }

    /**
     * @param  array<string, mixed>  $context
     */
    public function markRecoveryRow(SystemUpdateRecord $update, string $operationId, string $reason, string $detail, array $context = []): void
    {
        $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED, ['reason' => $reason, 'detail' => $detail, 'context' => $context]);

        // External marker — best effort; failure must not prevent DB row persistence.
        try {
            $this->recovery->markRequired($operationId, array_merge(['reason' => $reason, 'detail' => $detail], $context));
        } catch (\Throwable) {
            // Marker write failed; the DB row below is the surviving durable channel.
        }

        $update->persist([
            'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
            'error' => $reason.': '.$detail,
        ]);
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
            $manifest = $this->reader->manifest($update);
            $manifest['backend_probe_results'] = $results;
            $update->persist(['manifest' => $manifest]);
        });
    }

    public function persistSchemaState(int $updateId, SchemaMigrationState $state, string $phase): void
    {
        DB::transaction(function () use ($updateId, $state): void {
            $update = $this->lockRow($updateId);
            $manifest = $this->reader->manifest($update);
            $manifest['schema_migration_state'] = $state->toArray();
            $update->persist(['manifest' => $manifest]);
        });
        // L2: The journal append runs OUTSIDE the row transaction. A crash
        // between the row commit and this append leaves schema_migration_state
        // in the row but no matching phase in the journal. THE ROW IS
        // AUTHORITATIVE — persistPreCutoverSchemaState and schemaState() both
        // read manifest['schema_migration_state'] first and short-circuit on
        // its presence. Future code MUST NOT gate on hasPhase() alone; always
        // cross-check the manifest. The inverse (journal appended, row write
        // rolled back) is impossible here because the append runs after commit.
        $operationId = $this->reader->operationId($this->loadRow($updateId));
        if (! $this->journal->hasPhase($operationId, $phase)) {
            $this->journal->append($operationId, $phase, $state->toArray());
        }
    }

    /** @param array<string, mixed> $backend */
    public function persistPreCutoverSchemaState(
        SystemUpdateRecord $update,
        SchemaLifecycle $schema,
        array $backend,
    ): SchemaMigrationState {
        $manifest = $this->reader->manifest($update);
        $persisted = $manifest['schema_migration_state'] ?? null;
        if (is_array($persisted)) {
            return SchemaMigrationState::fromArray($persisted);
        }

        $state = $schema->recordPreCutoverBatch(
            ($backend['migrates'] ?? false) === true,
            is_array($backend['migration_inventory'] ?? null) ? $backend['migration_inventory'] : [],
        );
        $manifest['schema_migration_state'] = $state->toArray();
        $update->persist(['manifest' => $manifest]);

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
            $update->persist([
                'status' => LifecycleStatus::AWAITING_ROLLBACK_STOP,
                'error' => $error,
            ]);

            return $this->reader->operationId($update);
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
        $operationId = $this->reader->operationId($update);
        $hasPhase = $this->journal->hasPhase($operationId, JournalPhase::AWAITING_ROLLBACK_STOP);
        $isRollbackWait = $update->status() === LifecycleStatus::AWAITING_ROLLBACK_STOP;

        if ($isRollbackWait && ! $hasPhase) {
            $this->journal->append($operationId, JournalPhase::AWAITING_ROLLBACK_STOP, [
                'reason' => 'repaired_from_authoritative_row',
            ]);

            return;
        }

        if ($hasPhase && in_array($update->status(), [
            LifecycleStatus::AWAITING_NODE_RESTART,
            LifecycleStatus::AWAITING_FRONTEND_START,
            LifecycleStatus::SMOKE_TESTING,
        ], true)) {
            DB::transaction(function () use ($updateId): void {
                $row = $this->lockRow($updateId);
                $row->persist([
                    'status' => LifecycleStatus::AWAITING_ROLLBACK_STOP,
                    'error' => 'rollback_wait_reconciled_from_journal',
                ]);
            });
        }
    }

    public function writeCombinedReceipt(SystemUpdateRecord $update, SchemaMigrationState $state): void
    {
        $manifest = $this->reader->manifest($update);
        $operationId = $this->reader->operationId($update);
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
        $update->persist(['manifest' => $manifest]);
    }
}
