<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\BackendOperationPurpose;
use App\Services\Updater\V2\BootstrapService;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\PathValidator;
use App\Services\Updater\V2\SchemaLifecycle;
use App\Services\Updater\V2\SchemaMigrationState;
use App\Services\Updater\V2\SchemaRecoveryRequired;
use Illuminate\Support\Facades\DB;

/**
 * Phase B-undo: combined rollback window, rollback orchestration, and the
 * combined-failure handler.
 *
 * No lock acquisition, no mutation-window state. The window gates
 * (startMutationWindow / assertMayMutate) and the Reconcile capability the
 * coordinator still owns (reconcileInsideTransaction) are injected as
 * closures.
 */
final class RollbackPhase
{
    /** @var \Closure(): void */
    private readonly \Closure $startMutationWindow;

    /** @var \Closure(): void */
    private readonly \Closure $assertMayMutate;

    /** @var \Closure(int): array<string, mixed> */
    private readonly \Closure $reconcileInsideTransaction;

    public function __construct(
        private readonly ControlRoot $controlRoot,
        private readonly LayoutMap $layout,
        private readonly Journal $journal,
        private readonly DirectoryIdentity $identities,
        private readonly FrontendStageValidator $validator,
        private readonly PathValidator $paths,
        private readonly OperationPersistence $persistence,
        private readonly StagePhase $stagePhase,
        private readonly RenameBoundary $renameBoundary,
        \Closure $startMutationWindow,
        \Closure $assertMayMutate,
        \Closure $reconcileInsideTransaction,
    ) {
        $this->startMutationWindow = $startMutationWindow;
        $this->assertMayMutate = $assertMayMutate;
        $this->reconcileInsideTransaction = $reconcileInsideTransaction;
    }

    public function combinedRollbackWindow(int $updateId, SchemaLifecycle $schema): void
    {
        $update = $this->persistence->loadRow($updateId);
        $operationId = $this->operationId($update);
        $state = $this->schemaState($update);
        $schema->enterMaintenance($operationId, $state->targetBatch);
        $this->rollbackCombined($updateId, $schema, true);
    }

    public function rollbackCombined(
        int $updateId,
        SchemaLifecycle $schema,
        bool $nodeStopped,
    ): void {
        $update = $this->persistence->loadRow($updateId);
        $operationId = $this->operationId($update);
        $state = $this->schemaState($update);
        $schema->rollbackExact($operationId, $state);
        if ($state->migrates && ! $this->journal->hasPhase($operationId, JournalPhase::MIGRATION_ROLLED_BACK)) {
            $this->journal->append($operationId, JournalPhase::MIGRATION_ROLLED_BACK, ['batch' => $state->targetBatch]);
        }

        // Snapshot restore follows schema rollback while the new migration files
        // are still live. SchemaRecoveryRequired prevents reaching this point.
        $bootstrap = BootstrapService::fromConfig();
        $backendMovedToLive = $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE);
        if (! $backendMovedToLive) {
            // F4: BACKEND_MOVED_TO_LIVE may be missing if the crash happened
            // after the second rename but before the journal append. Check if
            // the live backend matches the activated/stage identity.
            $rollbackManifest = $this->manifest($update);
            $activatedIdentity = $rollbackManifest['backend_activated_identity'] ?? null;
            $stageIdentity = $rollbackManifest['backend_stage_identity'] ?? null;
            if (is_array($activatedIdentity) && $this->identities->matchesRecord($this->layout->backendPath(), $activatedIdentity)) {
                $backendMovedToLive = true;
            } elseif (is_array($stageIdentity) && $this->identities->matchesRecord($this->layout->backendPath(), $stageIdentity)) {
                $backendMovedToLive = true;
            }
        }
        if ($backendMovedToLive
            && ! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE)) {
            // F6: Prove maintenance was re-entered before any backend rollback
            // rename. No-op outside testing; armed in the post-up probe-failure
            // orchestration test.
            FaultInjection::observe(
                'combined_backend_rollback_down_present',
                fn () => is_file($this->layout->backendPath().'/storage/framework/down'),
            );
            // C/NEW: pass the exact pre-cutover identity so BootstrapService
            // validates the snapshot tree before the first rollback rename, and
            // converges a crashed second-rename window (B/F5).
            $rollbackUpdate = $this->persistence->loadRow($updateId);
            $rollbackManifest = $this->manifest($rollbackUpdate);
            $priorIdentity = $rollbackManifest['backend_prior_identity'] ?? null;
            $snapshotIdentity = $rollbackManifest['backend_snapshot_identity'] ?? null;
            if (! is_array($priorIdentity)) {
                $this->persistence->markRecoveryRow(
                    $rollbackUpdate,
                    $operationId,
                    'backend_prior_identity_missing',
                    'Exact pre-cutover backend identity is missing before rollback.',
                );

                throw new ControlPlaneException('Backend prior identity is required before rollback.');
            }
            if (is_array($snapshotIdentity) && ! IdentityAssertions::sameIdentity($priorIdentity, $snapshotIdentity)) {
                $this->persistence->markRecoveryRow(
                    $rollbackUpdate,
                    $operationId,
                    'backend_snapshot_identity_binding_mismatch',
                    'Persisted backend snapshot identity differs from prior-live identity.',
                );

                throw new ControlPlaneException('Backend snapshot identity differs from the recorded prior identity.');
            }
            $bootstrap->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $priorIdentity,
            );
        }

        // Frontend restore is journal-driven, never manifest-field-driven. The
        // DB transaction that performed the rename may have rolled back.
        if ($this->journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE)) {
            if (! $nodeStopped) {
                DB::transaction(function () use ($updateId): void {
                    $update = $this->persistence->lockRow($updateId);
                    $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_STOP])->save();
                });

                return;
            }

            ($this->reconcileInsideTransaction)($updateId);
            $update = $this->persistence->loadRow($updateId);
            if ((string) $update->status !== LifecycleStatus::AWAITING_ROLLBACK_START) {
                DB::transaction(function () use ($updateId): void {
                    $update = $this->persistence->lockRow($updateId);
                    $manifest = $this->manifest($update);
                    $manifest['rollback_dir'] = $this->frontendRollbackDir($this->operationId($update));
                    $update->forceFill([
                        'status' => LifecycleStatus::ROLLING_BACK_FRONTEND,
                        'manifest' => $manifest,
                    ])->save();
                    $this->performRollback($updateId);
                });
            }
        }

        $bootstrap->regenerateCaches($operationId);
        if ($nodeStopped) {
            DB::transaction(function () use ($updateId): void {
                $update = $this->persistence->lockRow($updateId);
                $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_START])->save();
            });

            return;
        }

        $schema->leaveMaintenance($operationId, $state->targetBatch);
        DB::transaction(function () use ($updateId): void {
            $update = $this->persistence->lockRow($updateId);
            $update->forceFill([
                'status' => LifecycleStatus::FAILED,
                'finished_at' => now(),
            ])->save();
        });
    }

    public function handleFailure(
        int $updateId,
        SchemaLifecycle $schema,
        string $entryStatus,
        \Throwable $failure,
    ): void {
        $currentUpdate = $this->persistence->loadRow($updateId);
        $currentStatus = (string) $currentUpdate->status;
        $currentManifest = $this->manifest($currentUpdate);
        if (is_array($currentManifest['verification'] ?? null)
            && in_array($entryStatus, [
                LifecycleStatus::AWAITING_NODE_RESTART,
                LifecycleStatus::AWAITING_FRONTEND_START,
                LifecycleStatus::SMOKE_TESTING,
                LifecycleStatus::AWAITING_ROLLBACK_START,
                LifecycleStatus::ROLLBACK_SMOKE_TESTING,
            ], true)) {
            // Verification already passed. The failure occurred during/after
            // maintenance exit, so same-op resume must finish the exit+terminal
            // commit rather than rolling back verified code.
            return;
        }

        if ($currentStatus === LifecycleStatus::CUTOVER_RECOVERY_REQUIRED) {
            // Durable recovery was already entered. Never rename the frontend.
            return;
        }

        if ($currentStatus === LifecycleStatus::AWAITING_ROLLBACK_STOP
            && ! in_array($entryStatus, [
                LifecycleStatus::AWAITING_ROLLBACK_STOP,
                LifecycleStatus::ROLLING_BACK_FRONTEND,
            ], true)) {
            // Node is serving after a verify failure. Never rename the frontend
            // until operator stop. This return does NOT apply when the entry
            // status indicates a rollback attempt was already in progress —
            // a failed rollback must escalate to recovery (finding 5).
            return;
        }

        if ($currentStatus === LifecycleStatus::AWAITING_ROLLBACK_STOP
            && in_array($entryStatus, [
                LifecycleStatus::AWAITING_ROLLBACK_STOP,
                LifecycleStatus::ROLLING_BACK_FRONTEND,
            ], true)) {
            // F5: A rollback attempt failed. Do not strand the row in
            // AWAITING_ROLLBACK_STOP — escalate to recovery.
            DB::transaction(function () use ($updateId, $failure): void {
                $update = $this->persistence->lockRow($updateId);
                $this->persistence->markRecoveryRow(
                    $update,
                    $this->operationId($update),
                    'combined_rollback_failed',
                    $failure->getMessage(),
                );
            });

            return;
        }

        if (in_array($entryStatus, [
            LifecycleStatus::AWAITING_FRONTEND_STOP,
            LifecycleStatus::ACTIVATING_FRONTEND,
        ], true) && $currentStatus === LifecycleStatus::AWAITING_NODE_RESTART) {
            // The frontend rename converged, but this mutation window has crossed
            // its first-rename boundary and cannot start an inverse swap. Require a
            // fresh same-claim operator Node-stop resume for whole-operation rollback.
            DB::transaction(function () use ($updateId, $failure): void {
                $update = $this->persistence->lockRow($updateId);
                $update->forceFill([
                    'status' => LifecycleStatus::AWAITING_ROLLBACK_STOP,
                    'error' => $failure->getMessage(),
                ])->save();
                $this->journal->append(
                    $this->operationId($update),
                    JournalPhase::AWAITING_ROLLBACK_STOP,
                    ['reason' => 'frontend_swap_failed_after_convergence'],
                );
            });

            return;
        }

        if (in_array($entryStatus, [
            LifecycleStatus::AWAITING_NODE_RESTART,
            LifecycleStatus::AWAITING_FRONTEND_START,
            LifecycleStatus::SMOKE_TESTING,
        ], true)) {
            // E: Any verify-window failure must re-enter maintenance before
            // persisting the operator-gated rollback wait. This covers generic
            // failures outside verifyCombinedFrontend's direct catch as well.
            $verifyOperationId = $this->operationId($this->persistence->loadRow($updateId));
            $verifyState = $this->schemaState($this->persistence->loadRow($updateId));
            $schema->enterMaintenance($verifyOperationId, $verifyState->targetBatch);

            $verifyOperationId = $this->persistence->persistRollbackWaitRow($updateId, $failure->getMessage());
            $this->persistence->appendRollbackWaitPhase($verifyOperationId, 'generic_verify_window_failed');

            return;
        }

        $schemaState = $this->manifest($this->persistence->loadRow($updateId))['schema_migration_state'] ?? null;
        if (! is_array($schemaState)) {
            // H1 defense-in-depth: cutoverWithNonce persists schema_migration_state
            // atomically with the claim, so reaching here without it means the
            // row is in an unrecoverable mid-cutover state (pre-H1 brick, a
            // future bug, or a manually corrupted manifest). Mark
            // CUTOVER_RECOVERY_REQUIRED rather than silently returning and
            // stranding the row with no operator path forward.
            DB::transaction(function () use ($updateId, $failure): void {
                $update = $this->persistence->lockRow($updateId);
                $operationId = $this->operationIdLoose($update) ?? 'unknown-'.$updateId;
                $this->persistence->markRecoveryRow(
                    $update,
                    $operationId,
                    'combined_schema_state_missing',
                    'Durable schema migration state is missing on combined-resume entry status: '.$failure->getMessage(),
                );
            });

            return;
        }

        $nodeStopped = in_array($entryStatus, [
            LifecycleStatus::AWAITING_FRONTEND_STOP,
            LifecycleStatus::AWAITING_ROLLBACK_STOP,
        ], true);

        // F6: Re-enter maintenance before rollbackCombined on any post-up
        // failure. The up-gap (and B1's live-during-verify window) may have
        // left Laravel up; backend restore must never run while the public
        // site is live.
        $rollbackOperationId = $this->operationId($this->persistence->loadRow($updateId));
        $rollbackState = $this->schemaState($this->persistence->loadRow($updateId));
        $schema->enterMaintenance($rollbackOperationId, $rollbackState->targetBatch);

        try {
            $this->rollbackCombined($updateId, $schema, $nodeStopped);
        } catch (SchemaRecoveryRequired $recoveryFailure) {
            $this->persistence->persistSchemaRecovery($updateId, $recoveryFailure);
            throw $recoveryFailure;
        } catch (ControlPlaneException $rollbackFailure) {
            DB::transaction(function () use ($updateId, $rollbackFailure): void {
                $update = $this->persistence->lockRow($updateId);
                $this->persistence->markRecoveryRow(
                    $update,
                    $this->operationId($update),
                    'combined_rollback_failed',
                    $rollbackFailure->getMessage(),
                );
            });
            throw $rollbackFailure;
        } catch (\Throwable $rollbackFailure) {
            // M2: Any other throwable (e.g., QueryException from lockForUpdate
            // if the DB connection drops mid-rollback, or a rethrown exception
            // from a nested DB::transaction inside rollbackCombined) must NOT
            // escape without a durable recovery marker. The combined path
            // does not wrap rollbackCombined in convergeWhileLocksHeld, so
            // without this arm the row can be left mid-mutation with no
            // CUTOVER_RECOVERY_REQUIRED transition and no external marker.
            DB::transaction(function () use ($updateId, $rollbackFailure): void {
                $update = $this->persistence->lockRow($updateId);
                $operationId = $this->operationIdLoose($update) ?? 'unknown-'.$updateId;
                $this->persistence->markRecoveryRow(
                    $update,
                    $operationId,
                    'combined_rollback_failed',
                    $rollbackFailure->getMessage(),
                );
            });
            // The preceding ControlPlaneException catch makes this arm
            // exclusively non-ControlPlane. Preserve the original throwable
            // exactly after durable recovery marking, as required by M2.
            throw $rollbackFailure;
        }
    }

    public function performRollback(int $updateId): void
    {
        $update = $this->persistence->lockRow($updateId);
        $this->assertV2Enabled();
        $operationId = $this->operationId($update);
        // Continue from either awaiting_rollback_stop (direct/test path) or
        // rolling_back_frontend (nonce-claimed path).
        $this->assertStatus($update, [
            LifecycleStatus::AWAITING_ROLLBACK_STOP,
            LifecycleStatus::ROLLING_BACK_FRONTEND,
        ]);
        $manifest = $this->manifest($update);
        $this->stagePhase->assertExactTuple($operationId, $manifest, (string) ($manifest['artifact_path'] ?? ''), requireClaimedJournal: true);

        $live = $this->layout->frontendPath();
        $rollbackDir = (string) ($manifest['rollback_dir'] ?? $this->frontendRollbackDir($operationId));
        $quarantineDir = $this->layout->quarantineRootFor($operationId).'/frontend';
        $expectedLiveBuild = (string) ($manifest['activated_build_id'] ?? '');
        $expectedRollbackBuild = (string) ($manifest['live_build_id_at_stage'] ?? '');
        $priorLive = $manifest['prior_live_identity'] ?? null;
        $activatedIdentity = $manifest['activated_identity'] ?? null;

        if (! is_dir($rollbackDir)) {
            throw new ControlPlaneException('Rollback frontend tree is missing; cannot roll back.');
        }
        if ($expectedLiveBuild === '' || $expectedRollbackBuild === '') {
            throw new ControlPlaneException('Rollback requires activated_build_id and live_build_id_at_stage bindings.');
        }
        if (is_dir($quarantineDir)) {
            throw new ControlPlaneException('Quarantine path already contains a tree; refusing rollback mutation.');
        }

        ($this->startMutationWindow)();
        ($this->assertMayMutate)();

        $currentLiveBuild = $this->validator->readBuildId($live);
        if (! hash_equals($expectedLiveBuild, $currentLiveBuild)) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'rollback_live_build_mismatch']);
            throw new ControlPlaneException("Live BUILD_ID for rollback is {$currentLiveBuild}; expected activated {$expectedLiveBuild}.");
        }

        // Live must carry the exact activated identity — mandatory, no skip.
        if (! is_array($activatedIdentity)) {
            $this->persistence->enterRecoveryForMissingIdentity($update, $operationId, 'activated_identity');
            throw new ControlPlaneException('activated_identity is mandatory for rollback; entered recovery.');
        }
        if (! $this->identities->matchesRecord($live, $activatedIdentity)) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'activated_identity_mismatch']);
            throw new ControlPlaneException('Live tree identity does not match the recorded activated identity; refusing rollback.');
        }

        $rollbackBuild = $this->validator->readBuildId($rollbackDir);
        if (! hash_equals($expectedRollbackBuild, $rollbackBuild)) {
            throw new ControlPlaneException("Rollback tree BUILD_ID is {$rollbackBuild}; expected prior live {$expectedRollbackBuild}.");
        }

        // Rollback tree must be the exact prior live identity — mandatory.
        if (! is_array($priorLive)) {
            $this->persistence->enterRecoveryForMissingIdentity($update, $operationId, 'prior_live_identity');
            throw new ControlPlaneException('prior_live_identity is mandatory for rollback; entered recovery.');
        }
        if (! $this->identities->matchesRecord($rollbackDir, $priorLive)) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'rollback_prior_identity_mismatch']);
            throw new ControlPlaneException('Rollback tree identity does not match the recorded prior-live identity; refusing rollback.');
        }

        $this->paths->assertSameFilesystem($live, $rollbackDir, 'live frontend', 'rollback frontend');
        $this->validator->assertNodeOwnership(rtrim($live, '/').'/'.ltrim((string) config('updater.v2.frontend_route_cache_path', '.next/server/app'), '/'));

        $update->forceFill(['status' => LifecycleStatus::ROLLING_BACK_FRONTEND])->save();
        if (! $this->journal->hasPhase($operationId, JournalPhase::ROLLING_BACK_FRONTEND)) {
            $this->journal->append($operationId, JournalPhase::ROLLING_BACK_FRONTEND, ['build_id' => $rollbackBuild]);
        }

        $this->renameBoundary->pairedRename(
            $update,
            $operationId,
            $live,
            $quarantineDir,
            $rollbackDir,
            $rollbackBuild,
            activation: false,
            incomingIdentity: $this->persistence->requireIdentity($manifest, 'prior_live_identity', $update, $operationId),
            holdingIdentity: $this->persistence->requireIdentity($manifest, 'activated_identity', $update, $operationId),
        );

        $this->persistence->finalizeAwaitingStart($update, $operationId, LifecycleStatus::AWAITING_ROLLBACK_START, JournalPhase::AWAITING_ROLLBACK_START, null, $rollbackBuild);
    }

    private function assertV2Enabled(): void
    {
        if (! (bool) config('updater.v2_enabled', false)) {
            throw new ControlPlaneException('Updater v2 is disabled.');
        }
        if (! $this->controlRoot->isConfigured()) {
            throw new ControlPlaneException('UPDATER_CONTROL_ROOT is not configured.');
        }
    }

    private function schemaState(SystemUpdate $update): SchemaMigrationState
    {
        $state = $this->manifest($update)['schema_migration_state'] ?? null;
        if (! is_array($state)) {
            throw new ControlPlaneException('Durable schema migration state is missing.');
        }

        return SchemaMigrationState::fromArray($state);
    }

    /**
     * @param  string|array<int, string>  $expected
     */
    private function assertStatus(SystemUpdate $update, string|array $expected): void
    {
        $expectedList = is_array($expected) ? $expected : [$expected];
        if (! in_array((string) $update->status, $expectedList, true)) {
            $list = implode(' or ', $expectedList);
            throw new ControlPlaneException("Update status is {$update->status}; expected {$list}.");
        }
    }

    private function operationIdLoose(SystemUpdate $update): ?string
    {
        $manifest = $this->manifest($update);
        $id = $manifest['operation_id'] ?? null;

        return is_string($id) && $id !== '' ? $id : null;
    }

    private function operationId(SystemUpdate $update): string
    {
        $id = $this->operationIdLoose($update);
        if ($id === null) {
            throw new ControlPlaneException('Update has no operation_id.');
        }

        return $id;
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

    private function frontendRollbackDir(string $operationId): string
    {
        return $this->layout->snapshotRootFor($operationId).'/frontend';
    }
}
