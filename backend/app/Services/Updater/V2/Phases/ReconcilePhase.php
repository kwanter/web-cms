<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\BackendOperationPurpose;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\DirectoryRole;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\NonceAuthority;
use App\Services\Updater\V2\RecoveryMarker;
use Illuminate\Support\Facades\DB;

/**
 * Crash-resume convergence + reconciliation (the converge brain).
 *
 * Stateless with respect to locks: converge() is invoked by the coordinator
 * (or phase closures) while the SAME mutation locks remain held, but it never
 * acquires or releases a lock itself. Rows are locked per transaction via
 * OperationPersistence::lockRow().
 *
 * This is the highest-risk cluster in the subsystem; treat every journal
 * phase check as load-bearing (the row is authoritative, the journal
 * classifies the filesystem topology).
 */
final class ReconcilePhase
{
    public function __construct(
        private readonly LayoutMap $layout,
        private readonly Journal $journal,
        private readonly DirectoryIdentity $identities,
        private readonly FrontendStageValidator $validator,
        private readonly RecoveryMarker $recovery,
        private readonly OperationPersistence $persistence,
        private readonly RenameBoundary $renameBoundary,
    ) {}

    /**
     * Converge after a Phase B exception WHILE THE SAME MUTATION LOCKS REMAIN
     * HELD. Never swallows failure: either persists the authoritative row+journal
     * state or raises an explicit convergence failure after writing a durable
     * recovery marker. Never silently continues to lock release.
     */
    public function converge(int $updateId): void
    {
        try {
            FaultInjection::maybeThrow('before_reconcile_convergence');
            DB::transaction(fn () => $this->reconcileRow($this->persistence->lockRow($updateId)));
        } catch (\Throwable $e) {
            // Durable marker FIRST while locks remain held.
            $update = $this->persistence->loadRow($updateId);
            $op = $this->operationIdLoose($update) ?? 'unknown-'.$updateId;
            $markerWritten = false;

            try {
                $this->recovery->markRequired($op, [
                    'reason' => 'convergence_failed',
                    'detail' => $e->getMessage(),
                    'update_id' => $updateId,
                ]);
                $markerWritten = true;
            } catch (\Throwable) {
                // Marker write failed — fall through to DB channel as sole survivor.
            }

            // Authoritative row/journal — the DB fallback channel. Must not be
            // skipped even when the marker succeeded; must not be silently
            // discarded when the marker failed.
            try {
                FaultInjection::maybeThrow('before_recovery_row_write');
                DB::transaction(function () use ($updateId, $e, $op): void {
                    $row = $this->persistence->lockRow($updateId);
                    $row->forceFill([
                        'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
                        'error' => 'convergence_failed: '.$e->getMessage(),
                    ])->save();
                    $this->journal->append($op, JournalPhase::RECOVERY_REQUIRED, [
                        'reason' => 'convergence_failed',
                        'detail' => $e->getMessage(),
                    ]);
                });
            } catch (\Throwable $rowError) {
                // Row write also failed. If marker was written, at least one
                // durable channel survives. If neither survived, propagate with
                // both errors so the caller knows.
                if (! $markerWritten) {
                    throw new ControlPlaneException(
                        'Convergence failed: neither durable marker nor DB row could be persisted. Marker: '
                        .$rowError->getMessage().'; Original: '.$e->getMessage(),
                        0,
                        $e,
                    );
                }
                // Marker survived — propagate the row failure alongside the original.
                throw new ControlPlaneException(
                    'Convergence failed: durable marker written but DB row failed: '.$rowError->getMessage(),
                    0,
                    $e,
                );
            }

            throw new ControlPlaneException(
                'Convergence failed while mutation locks held: '.$e->getMessage(),
                0,
                $e,
            );
        }
    }

    /**
     * @return array{operation_id: string, status: string, action: string}
     */
    public function reconcileInsideTransaction(int $updateId): array
    {
        return DB::transaction(fn () => $this->reconcileRow($this->persistence->lockRow($updateId)));
    }

    /**
     * @return array{operation_id: string, status: string, action: string}
     */
    public function reconcileRow(SystemUpdate $update): array
    {
        $operationId = $this->operationIdLoose($update);

        if ($operationId !== null && $this->recovery->isRequired($operationId)) {
            if ((string) $update->status !== LifecycleStatus::CUTOVER_RECOVERY_REQUIRED) {
                $update->forceFill(['status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED])->save();
            }

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
        }

        if ($operationId === null) {
            return ['operation_id' => '', 'status' => (string) $update->status, 'action' => 'no_operation'];
        }

        $manifest = $this->manifest($update);
        $live = $this->layout->frontendPath();
        $priorLive = $manifest['prior_live_identity'] ?? null;
        $expectedLiveBuild = (string) ($manifest['live_build_id_at_stage'] ?? '');
        $stagedBuild = (string) ($manifest['staged_build_id'] ?? '');
        $activatedBuild = (string) ($manifest['activated_build_id'] ?? $stagedBuild);
        $stageDir = (string) ($manifest['stage_dir'] ?? $this->frontendStageDir($operationId));
        $rollbackDir = (string) ($manifest['rollback_dir'] ?? $this->frontendRollbackDir($operationId));
        $activatedIdentity = $manifest['activated_identity'] ?? null;
        if ($this->journal->hasPhase($operationId, JournalPhase::BEFORE_LIVE_TO_ROLLBACK)
            && ! $this->journal->hasPhase($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK)
            && ! $this->journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE)) {
            return $this->reconcileBeforeFirstRename($update, $operationId, $live, $stageDir, $rollbackDir, $priorLive, $expectedLiveBuild, $stagedBuild, true, null);
        }

        if ($this->journal->hasPhase($operationId, JournalPhase::BEFORE_LIVE_TO_SNAPSHOT)
            && ! $this->journal->hasPhase($operationId, JournalPhase::LIVE_MOVED_TO_SNAPSHOT)
            && ! $this->journal->hasPhase($operationId, JournalPhase::ROLLBACK_MOVED_TO_LIVE)) {
            $quarantine = $this->layout->quarantineRootFor($operationId).'/frontend';

            return $this->reconcileBeforeFirstRename($update, $operationId, $live, $rollbackDir, $quarantine, $activatedIdentity, $activatedBuild, $expectedLiveBuild, false, $priorLive);
        }

        if ($this->journal->hasPhase($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK)
            && ! $this->journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE)
            && ! $this->journal->hasPhase($operationId, JournalPhase::COMPENSATION_SUCCEEDED)) {
            return $this->reconcileHalfSwap($update, $operationId, $live, $stageDir, $rollbackDir, true, $priorLive, $expectedLiveBuild, $stagedBuild, null);
        }

        if ($this->journal->hasPhase($operationId, JournalPhase::LIVE_MOVED_TO_SNAPSHOT)
            && ! $this->journal->hasPhase($operationId, JournalPhase::ROLLBACK_MOVED_TO_LIVE)
            && ! $this->journal->hasPhase($operationId, JournalPhase::COMPENSATION_SUCCEEDED)) {
            return $this->reconcileHalfSwap($update, $operationId, $live, $rollbackDir, $this->layout->quarantineRootFor($operationId).'/frontend', false, $activatedIdentity, $activatedBuild, $expectedLiveBuild, $priorLive);
        }

        if ($this->journal->hasPhase($operationId, JournalPhase::COMPENSATION_SUCCEEDED)
            && ! $this->journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE)
            && ! $this->journal->hasPhase($operationId, JournalPhase::ROLLBACK_MOVED_TO_LIVE)) {
            $isRollbackComp = $this->journal->hasPhase($operationId, JournalPhase::BEFORE_LIVE_TO_SNAPSHOT)
                || $this->journal->hasPhase($operationId, JournalPhase::LIVE_MOVED_TO_SNAPSHOT);
            $awaiting = $isRollbackComp
                ? LifecycleStatus::AWAITING_ROLLBACK_STOP
                : LifecycleStatus::AWAITING_FRONTEND_STOP;
            $phase = $isRollbackComp
                ? JournalPhase::AWAITING_ROLLBACK_STOP
                : JournalPhase::AWAITING_FRONTEND_STOP;
            // Validate restored live identity before advancing.
            $expectedRestored = $isRollbackComp ? $activatedIdentity : $priorLive;
            if (is_array($expectedRestored) && ! $this->identities->matchesRecord($live, $expectedRestored)) {
                $this->persistence->markRecoveryRow($update, $operationId, 'compensated_live_identity_mismatch', 'restored live identity does not match recorded identity');

                return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
            }
            $update->forceFill(['status' => $awaiting, 'error' => 'compensated_after_failed_second_rename'])->save();
            if (! $this->journal->hasPhase($operationId, $phase)) {
                $this->journal->append($operationId, $phase, ['reason' => 'compensated']);
            }

            return ['operation_id' => $operationId, 'status' => $awaiting, 'action' => 'compensated'];
        }

        if ($this->journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE)
            && ! $this->journal->hasPhase($operationId, JournalPhase::COMPLETED)
            && ! $this->journal->hasPhase($operationId, JournalPhase::BEFORE_LIVE_TO_SNAPSHOT)
            && ! $this->journal->hasPhase($operationId, JournalPhase::LIVE_MOVED_TO_SNAPSHOT)
            && ! $this->journal->hasPhase($operationId, JournalPhase::AWAITING_ROLLBACK_STOP)
            && ! in_array((string) $update->status, [LifecycleStatus::AWAITING_FRONTEND_START, LifecycleStatus::SMOKE_TESTING, LifecycleStatus::AWAITING_ROLLBACK_STOP, LifecycleStatus::COMPLETED], true)) {
            if (! $this->liveMatchesActivated($live, $manifest, $operationId)) {
                $this->persistence->markRecoveryRow($update, $operationId, 'post_activation_identity_mismatch', 'live does not match activated identity');

                return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
            }
            // The filesystem/journal may be ahead of a rolled-back DB transaction.
            // Reconstruct the deterministic bindings required by whole-operation
            // rollback before advancing the durable operator state.
            $manifest['rollback_dir'] = $rollbackDir;
            $manifest['activated_build_id'] = $stagedBuild;
            $manifest['activated_identity'] = $this->identities->identify($live);

            // Symmetric finalization: row + AWAITING journal together. Combined
            // cutover must still wait for the operator to start Node.
            $awaitingStatus = $this->isCombinedCutoverManifest($manifest)
                ? LifecycleStatus::AWAITING_NODE_RESTART
                : LifecycleStatus::AWAITING_FRONTEND_START;
            $awaitingPhase = $this->isCombinedCutoverManifest($manifest)
                ? JournalPhase::AWAITING_NODE_RESTART
                : JournalPhase::AWAITING_FRONTEND_START;
            $this->persistence->finalizeAwaitingStart(
                $update,
                $operationId,
                $awaitingStatus,
                $awaitingPhase,
                $manifest,
                (string) $manifest['activated_build_id'],
            );

            return ['operation_id' => $operationId, 'status' => $awaitingStatus, 'action' => 'advanced_after_frontend_swap'];
        }

        if ($this->journal->hasPhase($operationId, JournalPhase::ROLLBACK_MOVED_TO_LIVE)
            && ! $this->journal->hasPhase($operationId, JournalPhase::ROLLED_BACK)
            && ! in_array((string) $update->status, [LifecycleStatus::AWAITING_ROLLBACK_START, LifecycleStatus::ROLLBACK_SMOKE_TESTING, LifecycleStatus::ROLLED_BACK], true)) {
            if (! $this->identities->matchesRecord($live, $priorLive)) {
                $this->persistence->markRecoveryRow($update, $operationId, 'post_rollback_identity_mismatch', 'live does not match prior-live identity');

                return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
            }
            $this->persistence->finalizeAwaitingStart($update, $operationId, LifecycleStatus::AWAITING_ROLLBACK_START, JournalPhase::AWAITING_ROLLBACK_START, null, $expectedLiveBuild);

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::AWAITING_ROLLBACK_START, 'action' => 'advanced_to_awaiting_rollback_start'];
        }

        if ($this->journal->hasPhase($operationId, JournalPhase::AWAITING_FRONTEND_STOP)
            && ! $this->journal->hasPhase($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK)) {
            if ((string) $update->status !== LifecycleStatus::AWAITING_FRONTEND_STOP) {
                $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
            }

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::AWAITING_FRONTEND_STOP, 'action' => 'awaiting_frontend_stop'];
        }

        if ($this->journal->hasPhase($operationId, LifecycleStatus::AWAITING_CUTOVER_NONCE)
            && ! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE)
            && in_array((string) $update->status, [
                LifecycleStatus::CLAIM_PENDING_IDENTITY,
                LifecycleStatus::CLAIMED,
                LifecycleStatus::STAGING_BACKEND,
                LifecycleStatus::STAGING_FRONTEND,
                LifecycleStatus::AWAITING_CUTOVER_NONCE,
            ], true)) {
            if ((string) $update->status !== LifecycleStatus::AWAITING_CUTOVER_NONCE) {
                $update->forceFill(['status' => LifecycleStatus::AWAITING_CUTOVER_NONCE])->save();
            }

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::AWAITING_CUTOVER_NONCE, 'action' => 'awaiting_cutover_nonce'];
        }

        if (in_array((string) $update->status, [LifecycleStatus::CLAIM_PENDING_IDENTITY, LifecycleStatus::CLAIMED, LifecycleStatus::STAGING_BACKEND, LifecycleStatus::STAGING_FRONTEND], true)) {
            return ['operation_id' => $operationId, 'status' => (string) $update->status, 'action' => 'resumable_claim'];
        }

        return ['operation_id' => $operationId, 'status' => (string) $update->status, 'action' => 'noop'];
    }

    /**
     * @param  array<string, mixed>|null  $liveIdentity
     * @param  array<string, mixed>|null  $finishedIdentity
     * @return array{operation_id: string, status: string, action: string}
     */
    private function reconcileBeforeFirstRename(
        SystemUpdate $update,
        string $operationId,
        string $live,
        string $incomingDir,
        string $holdingDir,
        ?array $liveIdentity,
        string $expectedOldBuild,
        string $expectedIncomingBuild,
        bool $activation,
        ?array $finishedIdentity,
    ): array {
        $liveExists = is_dir($live);
        $holdingExists = is_dir($holdingDir);

        if ($liveExists && ! $holdingExists) {
            if ($this->treeIsExactIdentity($live, $liveIdentity, $expectedOldBuild)) {
                $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'reconcile_pre_first_rename']);
                $awaiting = $activation ? LifecycleStatus::AWAITING_FRONTEND_STOP : LifecycleStatus::AWAITING_ROLLBACK_STOP;
                $update->forceFill(['status' => $awaiting])->save();

                return ['operation_id' => $operationId, 'status' => $awaiting, 'action' => 'aborted_pre_swap'];
            }
            $this->persistence->markRecoveryRow($update, $operationId, 'ambiguous_pre_first_rename', 'live present but identity mismatch');

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
        }

        if (! $liveExists && $holdingExists && $this->treeIsExactIdentity($holdingDir, $liveIdentity, $expectedOldBuild)) {
            $this->journal->append($operationId, $activation ? JournalPhase::LIVE_MOVED_TO_ROLLBACK : JournalPhase::LIVE_MOVED_TO_SNAPSHOT, ['reconciled' => true, 'holding' => $holdingDir]);

            return $this->reconcileHalfSwap($update, $operationId, $live, $incomingDir, $holdingDir, $activation, $liveIdentity, $expectedOldBuild, $expectedIncomingBuild, $finishedIdentity);
        }

        $this->persistence->markRecoveryRow($update, $operationId, 'ambiguous_pre_first_rename', 'cannot classify BEFORE_* window');

        return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
    }

    /**
     * @param  array<string, mixed>|null  $holdingIdentity
     * @param  array<string, mixed>|null  $finishedIdentity
     * @return array{operation_id: string, status: string, action: string}
     */
    private function reconcileHalfSwap(
        SystemUpdate $update,
        string $operationId,
        string $live,
        string $incomingDir,
        string $holdingDir,
        bool $activation,
        ?array $holdingIdentity,
        string $expectedHoldingBuild,
        string $expectedIncomingBuild,
        ?array $finishedIdentity,
    ): array {
        $incomingExists = is_dir($incomingDir);
        $holdingExists = is_dir($holdingDir);
        $liveExists = is_dir($live);

        if (! $liveExists && $incomingExists && $holdingExists) {
            try {
                // Exact stage_identity (activation) / prior_live_identity (rollback) at incoming.
                $manifestNow = $this->manifest($update);
                $incomingIdentity = $activation
                    ? ($manifestNow['stage_identity'] ?? null)
                    : ($manifestNow['prior_live_identity'] ?? null);
                if (is_array($incomingIdentity)) {
                    if (! $this->identities->matchesRecord($incomingDir, $incomingIdentity)) {
                        throw new ControlPlaneException('incoming identity mismatch during finish');
                    }
                } elseif ($expectedIncomingBuild !== '') {
                    $this->identities->assertBuild($incomingDir, $expectedIncomingBuild);
                    $this->identities->assertIntact($incomingDir);
                }
                if ($expectedHoldingBuild !== '' && ! $this->treeIsExactIdentity($holdingDir, $holdingIdentity, $expectedHoldingBuild)) {
                    throw new ControlPlaneException('holding identity mismatch during finish');
                }

                if (! $this->renameBoundary->atomicRename($incomingDir, $live, 'reconcile_finish_second')) {
                    throw new ControlPlaneException('Reconcile finish rename failed.');
                }

                // Exact post-rename live identity.
                if (is_array($incomingIdentity) && ! $this->identities->matchesRecord($live, $incomingIdentity)) {
                    throw new ControlPlaneException('post-rename live identity mismatch after finish');
                }

                $this->journal->append($operationId, $activation ? JournalPhase::STAGE_MOVED_TO_LIVE : JournalPhase::ROLLBACK_MOVED_TO_LIVE, ['build_id' => $expectedIncomingBuild, 'reconciled' => true]);

                $manifest = $this->manifest($update);
                if ($activation) {
                    $manifest['rollback_dir'] = $holdingDir;
                    $manifest['activated_build_id'] = $expectedIncomingBuild;
                    $manifest['activated_identity'] = $this->identities->identify($live);
                } else {
                    $manifest['activated_identity'] = null;
                }
                $isCombined = $activation && $this->isCombinedCutoverManifest($manifest);
                $status = $activation
                    ? ($isCombined ? LifecycleStatus::AWAITING_NODE_RESTART : LifecycleStatus::AWAITING_FRONTEND_START)
                    : LifecycleStatus::AWAITING_ROLLBACK_START;
                $phase = $activation
                    ? ($isCombined ? JournalPhase::AWAITING_NODE_RESTART : JournalPhase::AWAITING_FRONTEND_START)
                    : JournalPhase::AWAITING_ROLLBACK_START;
                $this->persistence->finalizeAwaitingStart($update, $operationId, $status, $phase, $manifest, $expectedIncomingBuild);

                return ['operation_id' => $operationId, 'status' => $status, 'action' => 'finished_second_rename'];
            } catch (\Throwable $e) {
                return $this->reconcileCompensate($update, $operationId, $live, $holdingDir, $activation, $e, $holdingIdentity);
            }
        }

        if ($liveExists && ! $incomingExists) {
            $manifest = $this->manifest($update);
            $secondRenameIntent = $activation
                ? JournalPhase::BEFORE_STAGE_TO_LIVE
                : JournalPhase::BEFORE_ROLLBACK_TO_LIVE;
            $expectedLiveIdentity = $activation
                ? ($manifest['stage_identity'] ?? null)
                : ($manifest['prior_live_identity'] ?? null);
            $hasExactHolding = $holdingExists
                && IdentityAssertions::isFullIdentityRecord($holdingIdentity)
                && $this->identities->matchesRecord($holdingDir, $holdingIdentity);
            $hasExactLive = IdentityAssertions::isFullIdentityRecord($expectedLiveIdentity)
                && $this->identities->matchesRecord($live, $expectedLiveIdentity);

            if ($this->journal->hasPhase($operationId, $secondRenameIntent)
                && $hasExactHolding
                && $hasExactLive) {
                if ($activation) {
                    $manifest['rollback_dir'] = $holdingDir;
                    $manifest['activated_build_id'] = $expectedIncomingBuild;
                    $manifest['activated_identity'] = $this->identities->identify($live);
                    if (! $this->journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE)) {
                        $this->journal->append($operationId, JournalPhase::STAGE_MOVED_TO_LIVE, [
                            'build_id' => $expectedIncomingBuild,
                            'reconciled' => true,
                        ]);
                    }
                } elseif (! $this->journal->hasPhase($operationId, JournalPhase::ROLLBACK_MOVED_TO_LIVE)) {
                    $this->journal->append($operationId, JournalPhase::ROLLBACK_MOVED_TO_LIVE, [
                        'build_id' => $expectedIncomingBuild,
                        'reconciled' => true,
                    ]);
                }
                $isCombined = $activation && $this->isCombinedCutoverManifest($manifest);
                $status = $activation
                    ? ($isCombined ? LifecycleStatus::AWAITING_NODE_RESTART : LifecycleStatus::AWAITING_FRONTEND_START)
                    : LifecycleStatus::AWAITING_ROLLBACK_START;
                $phase = $activation
                    ? ($isCombined ? JournalPhase::AWAITING_NODE_RESTART : JournalPhase::AWAITING_FRONTEND_START)
                    : JournalPhase::AWAITING_ROLLBACK_START;
                $this->persistence->finalizeAwaitingStart($update, $operationId, $status, $phase, $manifest, $expectedIncomingBuild);

                return ['operation_id' => $operationId, 'status' => $status, 'action' => 'already_finished'];
            }
            $this->persistence->markRecoveryRow($update, $operationId, 'already_finished_identity_mismatch', 'live identity mismatch');

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
        }

        if (! $liveExists && $holdingExists && ! $incomingExists) {
            return $this->reconcileCompensate($update, $operationId, $live, $holdingDir, $activation, new ControlPlaneException('incoming missing during half-swap reconcile'), $holdingIdentity);
        }

        $this->persistence->markRecoveryRow($update, $operationId, 'ambiguous_half_swap', 'cannot determine finish vs compensate');

        return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
    }

    /**
     * @param  array<string, mixed>|null  $holdingIdentity
     * @return array{operation_id: string, status: string, action: string}
     */
    private function reconcileCompensate(
        SystemUpdate $update,
        string $operationId,
        string $live,
        string $holdingDir,
        bool $activation,
        \Throwable $cause,
        ?array $holdingIdentity = null,
    ): array {
        try {
            if (is_dir($live)) {
                throw new ControlPlaneException('Live exists during compensate reconcile.');
            }
            if (is_array($holdingIdentity) && ! $this->identities->matchesRecord($holdingDir, $holdingIdentity)) {
                throw new ControlPlaneException('Holding tree identity does not match recorded identity before reconcile compensation.');
            }
            if (! $this->renameBoundary->atomicRename($holdingDir, $live, 'reconcile_compensate')) {
                throw new ControlPlaneException('Compensation rename failed during reconcile.');
            }
            if (is_array($holdingIdentity) && ! $this->identities->matchesRecord($live, $holdingIdentity)) {
                throw new ControlPlaneException('Restored live identity does not match recorded holding identity after reconcile compensation.');
            }

            $this->journal->append($operationId, JournalPhase::COMPENSATION_STARTED, ['error' => $cause->getMessage(), 'reconciled' => true]);
            $this->journal->append($operationId, JournalPhase::COMPENSATION_SUCCEEDED, ['reconciled' => true]);
            $awaiting = $activation ? LifecycleStatus::AWAITING_FRONTEND_STOP : LifecycleStatus::AWAITING_ROLLBACK_STOP;
            $phase = $activation ? JournalPhase::AWAITING_FRONTEND_STOP : JournalPhase::AWAITING_ROLLBACK_STOP;
            $update->forceFill(['status' => $awaiting, 'error' => 'compensated: '.$cause->getMessage()])->save();
            if (! $this->journal->hasPhase($operationId, $phase)) {
                $this->journal->append($operationId, $phase, ['reason' => 'compensated']);
            }

            return ['operation_id' => $operationId, 'status' => $awaiting, 'action' => 'compensated'];
        } catch (\Throwable $e) {
            $this->persistence->markRecoveryRow($update, $operationId, 'compensation_failed', $e->getMessage());

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
        }
    }

    /**
     * Resolve the prior-live identity for a new operation. If the live tree has
     * a prior-release marker, capture it exactly. If absent, create + fsync a
     * fresh Live marker. A Stage marker at live is accepted only when a completed
     * deployment receipt proves it; Snapshot/Quarantine/unproven Stage fail.
     *
     * @return array<string, mixed>
     */
    public function resolvePriorLiveIdentity(string $operationId, string $liveBuild): array
    {
        $live = $this->layout->frontendPath();
        $existing = $this->identities->identify($live);

        if ($existing === null) {
            return $this->identities->captureOrCreate($live, DirectoryRole::Live, $operationId, $liveBuild, [
                'prior_live_for' => $operationId,
            ]);
        }

        $role = (string) ($existing['role'] ?? '');

        if ($role === DirectoryRole::Live->value) {
            return $existing;
        }

        if ($role === DirectoryRole::Stage->value) {
            // Accept a prior Stage marker at live ONLY with a completed deployment receipt.
            $receipt = $this->findDeploymentReceipt($existing);
            if ($receipt === null) {
                throw new ControlPlaneException('Prior Stage marker at live has no completed deployment receipt; refusing stage.');
            }

            return $existing;
        }

        throw new ControlPlaneException("Prior live tree carries a {$role} marker; refusing stage over unexpected role.");
    }

    /**
     * @param  array<string, mixed>  $identity
     */
    private function findDeploymentReceipt(array $identity): ?SystemUpdate
    {
        $digest = (string) ($identity['digest'] ?? '');
        $build = (string) ($identity['build_id'] ?? '');
        $op = (string) ($identity['operation_id'] ?? '');
        $path = (string) ($identity['path'] ?? '');
        if ($digest === '' || $build === '') {
            return null;
        }

        // Only COMPLETED is a deployment receipt.
        return SystemUpdate::query()
            ->where('status', LifecycleStatus::COMPLETED)
            ->latest('id')
            ->get()
            ->first(function (SystemUpdate $row) use ($digest, $build, $op, $path, $identity): bool {
                $manifest = is_array($row->getAttribute('manifest')) ? $row->getAttribute('manifest') : [];
                $activated = $manifest['activated_identity'] ?? null;
                if (! is_array($activated)) {
                    return false;
                }
                if (! hash_equals($digest, (string) ($activated['digest'] ?? ''))) {
                    return false;
                }
                if (! hash_equals($build, (string) ($activated['build_id'] ?? ''))) {
                    return false;
                }
                if ($op !== '' && ! hash_equals($op, (string) ($activated['operation_id'] ?? ''))) {
                    return false;
                }
                if ($path !== '' && isset($activated['path']) && ! hash_equals($path, (string) $activated['path'])) {
                    return false;
                }
                // Full identity record role semantics.
                if (isset($identity['role']) && isset($activated['role'])
                    && ! hash_equals((string) $identity['role'], (string) $activated['role'])) {
                    return false;
                }

                return true;
            });
    }

    public function assertCombinedResumeIdentities(SystemUpdate $update, bool $requireFrontendStage = true): void
    {
        $manifest = $this->manifest($update);
        $operationId = $this->operationId($update);

        // D/F7: Before the backend swap has completed, BOTH staged member trees
        // are mandatory. A missing stage is not evidence that it was activated;
        // only the durable BACKEND_MOVED_TO_LIVE phase permits the backend stage
        // to be absent. Fail closed and persist recovery before any rename.
        $backendMoved = $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE);
        $backendStage = $manifest['backend_stage_dir'] ?? null;
        $backendStageIdentity = $manifest['backend_stage_identity'] ?? null;
        $snapshotDir = dirname($this->layout->backendPath()).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
        // Fixup 07#2: topology alone is not provenance. The unjournaled-swap
        // exception is granted only when the journal proves the first rename
        // (live→snapshot) AND the second-rename intent (stage→live) actually
        // occurred. Otherwise the topology can be fabricated without a real
        // crash and the missing-backend exception must NOT promote.
        $swapProvenance = $this->journal->hasPhase($operationId, 'backend_live_moved_to_snapshot')
            && $this->journal->hasPhase($operationId, 'before_backend_stage_to_live');
        $isUnjournaledBackendSwap = ! $backendMoved
            && $swapProvenance
            && is_string($backendStage)
            && ! is_dir($backendStage)
            && is_array($backendStageIdentity)
            && is_dir($snapshotDir)
            && $this->identities->matchesRecord($this->layout->backendPath(), $backendStageIdentity);

        foreach ([
            ['member' => 'backend', 'path' => $backendStage, 'identity' => $backendStageIdentity, 'required' => ! $backendMoved && ! $isUnjournaledBackendSwap],
            ['member' => 'frontend', 'path' => $manifest['stage_dir'] ?? null, 'identity' => $manifest['stage_identity'] ?? null, 'required' => $requireFrontendStage],
        ] as $binding) {
            $path = $binding['path'];
            $identity = $binding['identity'];
            if (! is_string($path) || $path === '' || ! is_array($identity)) {
                $this->persistence->markRecoveryRow(
                    $update,
                    $operationId,
                    'combined_member_stage_binding_missing',
                    (string) $binding['member'].' stage binding is missing on combined resume',
                );

                throw new ControlPlaneException('Combined '.(string) $binding['member'].' stage binding is missing on resume.');
            }

            if ($binding['required'] && ! is_dir($path)) {
                $this->persistence->markRecoveryRow(
                    $update,
                    $operationId,
                    'combined_member_stage_missing',
                    (string) $binding['member'].' stage is missing on combined resume',
                    ['stage' => $path],
                );

                throw new ControlPlaneException('Combined '.(string) $binding['member'].' stage is missing on resume.');
            }

            if (is_dir($path) && ! $this->identities->matchesRecord($path, $identity)) {
                $this->persistence->markRecoveryRow(
                    $update,
                    $operationId,
                    'combined_member_stage_identity_drift',
                    (string) $binding['member'].' stage identity drifted on combined resume',
                    ['stage' => $path],
                );

                throw new ControlPlaneException('Staged member identity drifted on combined resume.');
            }
        }

        $backendLive = $manifest['backend_activated_identity'] ?? null;
        if (is_array($backendLive)
            && ! $this->identities->matchesRecord($this->layout->backendPath(), $backendLive)) {
            throw new ControlPlaneException('Live backend identity drifted on combined resume.');
        }
    }

    /** @param array<string, mixed>|null $identity */
    private function treeIsExactIdentity(string $treeDir, ?array $identity, string $expectedBuild): bool
    {
        if ($identity === null || $identity === []) {
            return false;
        }

        return $this->identities->matchesRecord($treeDir, $identity)
            && ($expectedBuild === '' || $this->buildMatches($treeDir, $expectedBuild));
    }

    /**
     * Activation live identity: prefer the recorded activated identity; fall
     * back to the stage marker (op=current, build=staged) carried onto live.
     *
     * @param  array<string, mixed>  $manifest
     */
    private function liveMatchesActivated(string $live, array $manifest, string $operationId): bool
    {
        $activated = $manifest['activated_identity'] ?? null;
        if ($activated !== null && $this->identities->matchesRecord($live, $activated)) {
            return true;
        }

        $staged = (string) ($manifest['staged_build_id'] ?? '');
        if ($staged === '') {
            return false;
        }

        try {
            $id = $this->identities->identify($live);
            if ($id === null) {
                return false;
            }
            $this->identities->assertIntact($live);

            return hash_equals($operationId, (string) ($id['operation_id'] ?? ''))
                && hash_equals($staged, (string) ($id['build_id'] ?? ''));
        } catch (\Throwable) {
            return false;
        }
    }

    /** @param array<string, mixed> $manifest */
    private function isCombinedCutoverManifest(array $manifest): bool
    {
        $claim = is_array($manifest['nonce_claim'] ?? null) ? $manifest['nonce_claim'] : [];

        return ($manifest['package_kind'] ?? null) === 'combined'
            && ($claim['action'] ?? null) === NonceAuthority::ACTION_CUTOVER;
    }

    private function buildMatches(string $treeDir, string $expected): bool
    {
        try {
            return hash_equals($expected, $this->validator->readBuildId($treeDir));
        } catch (\Throwable) {
            return false;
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

    private function frontendStageDir(string $operationId): string
    {
        return $this->layout->stageRootFor($operationId).'/frontend';
    }

    private function frontendRollbackDir(string $operationId): string
    {
        return $this->layout->snapshotRootFor($operationId).'/frontend';
    }
}
