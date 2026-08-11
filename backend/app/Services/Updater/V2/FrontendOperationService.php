<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\Phases\ActivatePhase;
use App\Services\Updater\V2\Phases\OperationPersistence;
use App\Services\Updater\V2\Phases\ReconcilePhase;
use App\Services\Updater\V2\Phases\RenameBoundary;
use App\Services\Updater\V2\Phases\RollbackPhase;
use App\Services\Updater\V2\Phases\StagePhase;
use App\Services\Updater\V2\Phases\VerifyPhase;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The single final public mutation facade for updater-v2 two-phase frontend
 * operations.
 *
 * This class is FINAL and NOT inherited. Every lock acquisition, row claim,
 * filesystem mutation, compensation, reconciliation, and failure convergence
 * lives in PRIVATE methods. There is no mutation engine, capability, raw-lock
 * coordinator, or reentrancy bypass to subclass or call around. Tests exercise
 * only the public operations plus {@see FaultInjection}; no subclass or
 * reflection wrapper may expose mutation internals.
 *
 * Fixed mutation order (always, held for the whole public operation):
 *   1. external flock
 *   2. v2 cache lock (120s hint)
 *   3. shared legacy mutation lock (single configured name)
 *   4. SystemUpdate row lock (per row transaction)
 *
 * Failure convergence happens WHILE THE SAME MUTATION LOCKS REMAIN HELD: a
 * Phase B exception rolls back its row transaction, then a new transaction
 * reconciles row state against the durable external journal/identities and
 * commits the authoritative awaiting/recovery status before locks release.
 */
final class FrontendOperationService
{
    public function __construct(
        private readonly ControlRoot $controlRoot,
        private readonly LayoutMap $layout,
        private readonly Journal $journal,
        private readonly RecoveryMarker $recovery,
        private readonly FrontendStageValidator $validator,
        private readonly DirectoryIdentity $identities,
        private readonly LivenessProbe $liveness = new LivenessProbe,
        private readonly StartVerifier $verifier = new StartVerifier,
        private readonly PathValidator $paths = new PathValidator,
        ?OperationPersistence $persistence = null,
    ) {
        $this->persistence = $persistence ?? new OperationPersistence($this->journal, $this->recovery, $this->controlRoot, $this->paths);
        $this->renameBoundary = new RenameBoundary(
            $this->journal,
            $this->identities,
            $this->paths,
            $this->validator,
            $this->persistence,
            fn () => $this->assertMayMutate(),
            fn () => $this->markFirstRenameSucceeded(),
            fn (PostRenameAction $action) => $this->assertMayPerformPostRename($action),
        );
        $this->reconcilePhase = new ReconcilePhase(
            $this->layout,
            $this->journal,
            $this->identities,
            $this->validator,
            $this->recovery,
            $this->persistence,
            $this->renameBoundary,
        );
        $this->stagePhase = new StagePhase(
            $this->controlRoot,
            $this->layout,
            $this->journal,
            $this->identities,
            $this->validator,
            $this->persistence,
            $this->recovery,
            fn (string $operationId, string $liveBuild): array => $this->reconcilePhase->resolvePriorLiveIdentity($operationId, $liveBuild),
            fn (string $from, string $to, string $label): bool => $this->renameBoundary->atomicRename($from, $to, $label),
        );
        $this->verifyPhase = new VerifyPhase(
            $this->layout,
            $this->journal,
            $this->persistence,
            $this->verifier,
        );
        $this->activatePhase = new ActivatePhase(
            $this->controlRoot,
            $this->layout,
            $this->journal,
            $this->identities,
            $this->validator,
            $this->liveness,
            $this->persistence,
            $this->stagePhase,
            $this->renameBoundary,
            fn (SystemUpdate $update, bool $requireFrontendStage = true) => $this->reconcilePhase->assertCombinedResumeIdentities($update, $requireFrontendStage),
            fn (int $updateId): array => $this->reconcilePhase->reconcileInsideTransaction($updateId),
            function (int $updateId): void {
                $this->reconcilePhase->converge($updateId);
            },
            function (): void {
                $this->startMutationWindow();
            },
            function (): void {
                $this->assertMayMutate();
            },
        );
        $this->rollbackPhase = new RollbackPhase(
            $this->controlRoot,
            $this->layout,
            $this->journal,
            $this->identities,
            $this->validator,
            $this->paths,
            $this->persistence,
            $this->stagePhase,
            $this->renameBoundary,
            function (): void {
                $this->startMutationWindow();
            },
            function (): void {
                $this->assertMayMutate();
            },
            fn (int $updateId): array => $this->reconcilePhase->reconcileInsideTransaction($updateId),
        );
    }

    // --- Mutation-window state (replaces deleted Authority class) ---
    private ?ExternalFlock $heldFlock = null;

    private ?Lock $heldCacheLock = null;

    private ?Lock $heldLegacyLock = null;

    private ?Carbon $mutationStartedAt = null;

    private bool $firstRenameSucceeded = false;

    private ?Carbon $locksAcquiredAt = null;

    private int $leaseSeconds = 120;

    private int $deadlineSeconds = 45;

    private readonly OperationPersistence $persistence;

    private readonly StagePhase $stagePhase;

    private readonly VerifyPhase $verifyPhase;

    private readonly RenameBoundary $renameBoundary;

    private readonly ActivatePhase $activatePhase;

    private readonly RollbackPhase $rollbackPhase;

    private readonly ReconcilePhase $reconcilePhase;

    public static function fromConfig(): self
    {
        $paths = new PathValidator;
        $root = ControlRoot::fromConfig($paths);
        $layout = LayoutMap::fromConfig($paths);
        $files = new AtomicFile;
        $journal = new Journal($root, $files);
        $identities = new DirectoryIdentity($files);
        $validator = new FrontendStageValidator($paths);

        return new self(
            $root,
            $layout,
            $journal,
            new RecoveryMarker($root, $files),
            $validator,
            $identities,
            new LivenessProbe,
            new StartVerifier(new LivenessProbe, $validator),
            $paths,
        );
    }

    /**
     * Stage a complete frontend tree.
     *
     * @return array{operation_id: string, stage_dir: string, build_id: string}
     */
    public function stage(int $updateId, string $artifactPath): array
    {
        // Direct facade entry must independently enforce v2 + package eligibility.
        $this->assertV2Enabled();
        $preflight = $this->persistence->loadRow($updateId);
        $preManifest = $this->manifest($preflight);
        (new PackageManifestValidator)->assertEligible($preManifest);
        if (! (new PackageManifestValidator)->requiresTwoPhaseFrontend($preManifest)) {
            throw new ControlPlaneException(
                'Package is not eligible for two-phase frontend staging; refusing direct stage.',
            );
        }

        $this->acquireMutationLocks();

        try {
            // Always complete any missing CLAIMED journal before Phase B.
            $this->stagePhase->completeClaimIfNeeded($updateId, $artifactPath);

            $claim = $this->stagePhase->claimStage($updateId, $artifactPath);

            if ($claim['mode'] === 'reconcile') {
                $this->reconcilePhase->reconcileInsideTransaction($updateId);
                $update = $this->persistence->loadRow($updateId);
                $manifest = $this->manifest($update);

                return [
                    'operation_id' => (string) ($manifest['operation_id'] ?? $claim['operation_id']),
                    'stage_dir' => (string) ($manifest['stage_dir'] ?? ''),
                    'build_id' => (string) ($manifest['staged_build_id'] ?? ''),
                ];
            }

            try {
                return DB::transaction(function () use ($updateId, $artifactPath): array {
                    $this->startMutationWindow();

                    return $this->stagePhase->stageFiles($updateId, $artifactPath);
                });
            } catch (\Throwable $e) {
                $this->reconcilePhase->converge($updateId);

                throw $e;
            }
        } finally {
            $this->releaseMutationLocks();
        }
    }

    /**
     * Activate the staged frontend after the operator has stopped Node.
     *
     * Production requires a consumed Filament nonce claim. Testing may bypass
     * via config so existing unit/feature matrices remain exercisable without a
     * full Filament session. Artisan never issues nonces.
     */
    public function activate(int $updateId): void
    {
        if (! app()->environment('testing') || (bool) config('updater.v2.nonce.require_in_testing', false)) {
            throw new ControlPlaneException(
                'Cutover activate requires a Filament nonce; use activateWithNonce() or issueNonce() + activateWithNonce().',
            );
        }

        $this->doActivate($updateId);
    }

    /**
     * Activate with a consumed Filament nonce. Acquires fixed mutation locks,
     * then in ONE atomic row transaction: validates+consumes the nonce phrase,
     * persists the full nonce_claim, and transitions status to
     * activating_frontend BEFORE the transaction commits. There is no
     * consumed+claimed+awaiting gap. A crash after the claim commit but before
     * filesystem work leaves a resumable activating_frontend lifecycle.
     *
     * Filesystem work continues from the already-claimed activating_frontend
     * status without reopening authorization.
     *
     * @return array{operation_id: string, action: string, status: string}
     */
    public function activateWithNonce(int $updateId, string $phrase): array
    {
        $this->acquireMutationLocks();

        try {
            // Atomic claim: consume nonce + persist claim + transition to
            // activating_frontend — all in one transaction before FS work.
            $claim = null;
            try {
                $claim = DB::transaction(function () use ($updateId, $phrase): array {
                    $update = $this->persistence->lockRow($updateId);
                    $this->assertNotRecovery($update);

                    $result = $this->nonceAuthority()->validateAndConsume(
                        $update,
                        NonceAuthority::ACTION_ACTIVATE,
                        $phrase,
                    );

                    // Transition to activating_frontend atomically with the claim.
                    $update->forceFill([
                        'status' => LifecycleStatus::ACTIVATING_FRONTEND,
                    ])->save();

                    // Append lifecycle-claimed audit evidence.
                    $update->appendLog('Cutover lifecycle claimed; activating frontend.', [
                        'action' => NonceAuthority::ACTION_ACTIVATE,
                        'operation_id' => $result['operation_id'],
                        'attestation_id' => $result['attestation_id'],
                        'generation' => $result['generation'],
                        'phase' => 'activating_frontend',
                    ]);

                    return $result;
                });
            } catch (ControlPlaneException $e) {
                if ($e->rejectionContext() !== null) {
                    $this->nonceAuthority()->applyRejection($e->rejectionContext());
                }
                throw $e;
            }

            // Fault hook: crash here leaves a resumable activating_frontend row.
            FaultInjection::maybeThrow('after_claim_before_fs:activate');

            try {
                DB::transaction(fn () => $this->activatePhase->performActivation($updateId));
            } catch (\Throwable $e) {
                $this->reconcilePhase->converge($updateId);

                throw $e;
            }

            $update = $this->persistence->loadRow($updateId);

            return [
                'operation_id' => $claim['operation_id'],
                'action' => NonceAuthority::ACTION_ACTIVATE,
                'status' => (string) $update->status,
            ];
        } finally {
            $this->releaseMutationLocks();
        }
    }

    /**
     * Consume the single combined cutover claim and continue the backend-first
     * operation under the fixed mutation locks.
     *
     * @return array{operation_id: string, action: string, status: string}
     */
    public function cutoverWithNonce(int $updateId, string $phrase): array
    {
        $this->acquireMutationLocks();

        try {
            // H1: claim + ACTIVATING_BACKEND + schema_migration_state commit in
            // ONE row transaction. A crash after this commit can no longer
            // leave the row with a consumed nonce claim but no schema state,
            // which previously bricked resume (performBackendWindow's
            // schemaState() throw fell through handleCombinedFailure's silent
            // return).
            $claim = null;
            try {
                $claim = DB::transaction(function () use ($updateId, $phrase): array {
                    $update = $this->persistence->lockRow($updateId);
                    $this->assertNotRecovery($update);
                    $result = $this->nonceAuthority()->validateAndConsume(
                        $update,
                        NonceAuthority::ACTION_CUTOVER,
                        $phrase,
                    );

                    // Test-only pre-persist crash point. Because this hook is INSIDE
                    // the claim transaction, a fault rolls back nonce consumption
                    // and status together. Same-phrase retry remains valid.
                    FaultInjection::maybeThrow('after_claim_before_schema_state:cutover');

                    $manifest = $this->manifest($update);
                    $backend = is_array($manifest['backend'] ?? null) ? $manifest['backend'] : [];
                    $this->persistence->persistPreCutoverSchemaState(
                        $update,
                        SchemaLifecycle::fromConfig(),
                        $backend,
                    );
                    $update->forceFill(['status' => LifecycleStatus::ACTIVATING_BACKEND])->save();

                    return $result;
                });
            } catch (ControlPlaneException $e) {
                if ($e->rejectionContext() !== null) {
                    $this->nonceAuthority()->applyRejection($e->rejectionContext());
                }
                throw $e;
            }

            // H1/L2: journal append runs OUTSIDE the row transaction. The DB
            // row is authoritative — persistSchemaState's out-of-tx journal
            // append is the same pattern; resume reads schema_migration_state
            // from the manifest, never from the journal phase alone.
            $update = $this->persistence->loadRow($updateId);
            $operationId = $this->operationId($update);
            $stateArray = $this->manifest($update)['schema_migration_state'] ?? null;
            if (is_array($stateArray)
                && ! $this->journal->hasPhase($operationId, JournalPhase::MIGRATION_BATCH_RECORDED)) {
                $this->journal->append($operationId, JournalPhase::MIGRATION_BATCH_RECORDED, $stateArray);
            }

            // Fault hook remains AFTER the (now atomic) persist so the existing
            // M5 test still proves "N persisted, then crash before runCombinedCutover."
            FaultInjection::maybeThrow('after_pre_cutover_schema_state:cutover');
            $this->runCombinedCutover($updateId);

            return [
                'operation_id' => $claim['operation_id'],
                'action' => NonceAuthority::ACTION_CUTOVER,
                'status' => (string) $this->persistence->loadRow($updateId)->status,
            ];
        } finally {
            $this->releaseMutationLocks();
        }
    }

    /**
     * Inverse rollback after the operator has stopped Node.
     * Production requires a consumed Filament nonce claim.
     */
    public function rollback(int $updateId): void
    {
        if (! app()->environment('testing') || (bool) config('updater.v2.nonce.require_in_testing', false)) {
            throw new ControlPlaneException(
                'Cutover rollback requires a Filament nonce; use rollbackWithNonce().',
            );
        }

        $this->doRollback($updateId);
    }

    /**
     * Rollback with a consumed Filament nonce. Acquires fixed mutation locks,
     * then in ONE atomic row transaction: validates+consumes the nonce phrase,
     * persists the full nonce_claim, and transitions status to
     * rolling_back_frontend BEFORE the transaction commits. A crash after the
     * claim commit but before filesystem work leaves a resumable
     * rolling_back_frontend lifecycle.
     *
     * @return array{operation_id: string, action: string, status: string}
     */
    public function rollbackWithNonce(int $updateId, string $phrase): array
    {
        $this->acquireMutationLocks();

        try {
            // Atomic claim: consume nonce + persist claim + transition to
            // rolling_back_frontend — all in one transaction before FS work.
            $claim = null;
            try {
                $claim = DB::transaction(function () use ($updateId, $phrase): array {
                    $update = $this->persistence->lockRow($updateId);
                    $this->assertNotRecovery($update);

                    $result = $this->nonceAuthority()->validateAndConsume(
                        $update,
                        NonceAuthority::ACTION_ROLLBACK,
                        $phrase,
                    );

                    $update->forceFill([
                        'status' => LifecycleStatus::ROLLING_BACK_FRONTEND,
                    ])->save();

                    $update->appendLog('Cutover lifecycle claimed; rolling back frontend.', [
                        'action' => NonceAuthority::ACTION_ROLLBACK,
                        'operation_id' => $result['operation_id'],
                        'attestation_id' => $result['attestation_id'],
                        'generation' => $result['generation'],
                        'phase' => 'rolling_back_frontend',
                    ]);

                    return $result;
                });
            } catch (ControlPlaneException $e) {
                if ($e->rejectionContext() !== null) {
                    $this->nonceAuthority()->applyRejection($e->rejectionContext());
                }
                throw $e;
            }

            // Fault hook: crash here leaves a resumable rolling_back_frontend row.
            FaultInjection::maybeThrow('after_claim_before_fs:rollback');

            try {
                DB::transaction(fn () => $this->rollbackPhase->performRollback($updateId));
            } catch (\Throwable $e) {
                $this->reconcilePhase->converge($updateId);

                throw $e;
            }

            $update = $this->persistence->loadRow($updateId);

            return [
                'operation_id' => $claim['operation_id'],
                'action' => NonceAuthority::ACTION_ROLLBACK,
                'status' => (string) $update->status,
            ];
        } finally {
            $this->releaseMutationLocks();
        }
    }

    /**
     * Issue (or reissue) a cutover nonce under fixed mutation locks.
     * Derives operator/session from the current Filament HTTP request.
     *
     * @return array{plaintext: string, attestation_id: string, operation_id: string, action: string, generation: int, expires_at: string, phrase_prefix: string}
     */
    public function issueNonce(int $updateId, string $action): array
    {
        $this->acquireMutationLocks();

        try {
            return DB::transaction(function () use ($updateId, $action): array {
                $update = $this->persistence->lockRow($updateId);

                return $this->nonceAuthority()->issue($update, $action);
            });
        } finally {
            $this->releaseMutationLocks();
        }
    }

    private function doActivate(int $updateId): void
    {
        $this->acquireMutationLocks();

        try {
            if (! $this->phaseACheckActivate($updateId)) {
                $update = $this->persistence->loadRow($updateId);
                if ((string) $update->status === LifecycleStatus::AWAITING_FRONTEND_START) {
                    return;
                }
                if ((string) $update->status !== LifecycleStatus::AWAITING_FRONTEND_STOP
                    && (string) $update->status !== LifecycleStatus::ACTIVATING_FRONTEND) {
                    throw new ControlPlaneException('Cannot activate update in status '.$update->status.'; expected awaiting_frontend_stop.');
                }
            }

            try {
                DB::transaction(fn () => $this->activatePhase->performActivation($updateId));
            } catch (\Throwable $e) {
                $this->reconcilePhase->converge($updateId);

                throw $e;
            }
        } finally {
            $this->releaseMutationLocks();
        }
    }

    private function doRollback(int $updateId): void
    {
        $this->acquireMutationLocks();

        try {
            if (! $this->phaseACheckRollback($updateId)) {
                $update = $this->persistence->loadRow($updateId);
                if ((string) $update->status === LifecycleStatus::AWAITING_ROLLBACK_START) {
                    return;
                }
                if ((string) $update->status !== LifecycleStatus::AWAITING_ROLLBACK_STOP
                    && (string) $update->status !== LifecycleStatus::ROLLING_BACK_FRONTEND) {
                    throw new ControlPlaneException('Cannot roll back update in status '.$update->status.'; expected awaiting_rollback_stop.');
                }
            }

            try {
                DB::transaction(fn () => $this->rollbackPhase->performRollback($updateId));
            } catch (\Throwable $e) {
                $this->reconcilePhase->converge($updateId);

                throw $e;
            }
        } finally {
            $this->releaseMutationLocks();
        }
    }

    /**
     * Post-start verification under fixed authority (outside the 45s window).
     *
     * @return array{build_id: string, homepage_ok: bool, asset_ok: bool, route_cache_ok: bool, served_build_verified: bool}
     */
    public function verifyStart(int $updateId): array
    {
        $this->acquireMutationLocks();
        $this->verifyPhase->resetPendingFailure();

        try {
            try {
                return DB::transaction(fn () => $this->verifyPhase->performVerify($updateId));
            } catch (\Throwable $e) {
                $this->verifyPhase->flushPendingFailure($updateId);

                throw $e;
            }
        } finally {
            $this->releaseMutationLocks();
        }
    }

    /**
     * Resume a previously claimed operation by verifying the same exact phrase
     * matches the consumed claim. The same phrase may ONLY resume the same
     * claimed operation — it never creates or claims another one. Resume
     * continues the claimed activation/rollback action, then reconciles its
     * filesystem journal.
     *
     * @return array{operation_id: string, status: string, action: string, resumed?: bool}
     */
    public function resumeWithClaim(int $updateId, string $phrase): array
    {
        $this->acquireMutationLocks();

        try {
            // Validate the phrase against the consumed claim (atomic).
            $result = DB::transaction(function () use ($updateId, $phrase): array {
                $update = $this->persistence->lockRow($updateId);
                $this->assertNotRecovery($update);

                return $this->nonceAuthority()->validateResume($update, $phrase);
            });

            // Repair row/journal rollback-wait asymmetry before selecting a resume
            // path. The DB row is authoritative; journal-ahead pre-wait residue
            // fails closed to rollback instead of re-entering verification.
            if ($result['action'] === NonceAuthority::ACTION_CUTOVER) {
                $this->persistence->reconcileRollbackWaitEvidence($updateId);
            }

            // Continue the claimed action. Combined resume re-enters maintenance
            // outside a rollbackable DB transaction before reconciling durable state.
            if ($result['action'] === NonceAuthority::ACTION_CUTOVER) {
                $this->runCombinedCutover($updateId);
            } else {
                try {
                    if ($result['action'] === NonceAuthority::ACTION_ROLLBACK) {
                        DB::transaction(fn () => $this->rollbackPhase->performRollback($updateId));
                    } else {
                        DB::transaction(fn () => $this->activatePhase->performActivation($updateId));
                    }
                } catch (\Throwable $e) {
                    // FS work failed — converge to a resumable/recovery state, but
                    // this does NOT clear the claim. Re-throw so the operator sees it.
                    $this->reconcilePhase->converge($updateId);

                    throw $e;
                }
            }

            $update = $this->persistence->loadRow($updateId);

            return [
                'operation_id' => $result['operation_id'],
                'status' => (string) $update->status,
                'action' => $result['action'],
                'resumed' => true,
            ];
        } finally {
            $this->releaseMutationLocks();
        }
    }

    /**
     * Reconcile a named operation from row + journal + identities + filesystem.
     *
     * @return array{operation_id: string, status: string, action: string}
     */
    public function reconcile(int $updateId): array
    {
        $this->acquireMutationLocks();

        try {
            return $this->reconcilePhase->reconcileInsideTransaction($updateId);
        } finally {
            $this->releaseMutationLocks();
        }
    }

    // ------------------------------------------------------------------ locks

    /**
     * Acquire the fixed mutation order: external flock → v2 cache → shared
     * legacy mutation lock. The row lock is taken per row transaction.
     */
    private function acquireMutationLocks(): void
    {
        $flock = new ExternalFlock($this->controlRoot->globalLockPath());
        if (! $flock->acquire()) {
            throw new ControlPlaneException('Another updater-v2 operation holds the external flock.');
        }

        $lease = (int) config('updater.v2.cache_lease_seconds', 120);
        $legacyLease = (int) config('updater.mutation_lock_lease_seconds', 1800);
        $deadline = (int) config('updater.v2.mutation_deadline_seconds', 45);

        try {
            $cacheLock = $this->acquireCacheLock($this->legacyName('system-update-v2-cachelock'), $lease, 'v2');
        } catch (\Throwable $e) {
            $flock->release();

            throw $e;
        }

        try {
            $legacyLock = $this->acquireCacheLock($this->mutationLockName(), $legacyLease, 'mutation');
        } catch (\Throwable $e) {
            $cacheLock->release();
            $flock->release();

            throw $e;
        }

        $this->heldFlock = $flock;
        $this->heldCacheLock = $cacheLock;
        $this->heldLegacyLock = $legacyLock;
        $this->locksAcquiredAt = Carbon::now();
        $this->leaseSeconds = $lease;
        $this->deadlineSeconds = $deadline;
        $this->mutationStartedAt = null;
        $this->firstRenameSucceeded = false;
    }

    private function releaseMutationLocks(): void
    {
        if ($this->heldLegacyLock !== null) {
            $this->heldLegacyLock->release();
            $this->heldLegacyLock = null;
        }
        if ($this->heldCacheLock !== null) {
            $this->heldCacheLock->release();
            $this->heldCacheLock = null;
        }
        if ($this->heldFlock !== null) {
            $this->heldFlock->release();
            $this->heldFlock = null;
        }
        $this->mutationStartedAt = null;
        $this->firstRenameSucceeded = false;
    }

    private function startMutationWindow(): void
    {
        if ($this->mutationStartedAt === null) {
            $this->mutationStartedAt = Carbon::now();
        }
    }

    private function assertMayMutate(): void
    {
        if ($this->firstRenameSucceeded) {
            throw new ControlPlaneException('Generic mutation is not authorized after the first rename; only finish or compensation may proceed.');
        }
        if ($this->heldFlock === null || ! $this->heldFlock->owned()) {
            throw new ControlPlaneException('Lost external flock; aborting updater-v2 operation.');
        }
        if ($this->locksAcquiredAt !== null && ! Carbon::now()->isBefore($this->locksAcquiredAt->copy()->addSeconds($this->leaseSeconds))) {
            throw new ControlPlaneException('Updater-v2 cache lease expired before the first rename; aborting without live mutation.');
        }
        if ($this->mutationStartedAt === null) {
            throw new ControlPlaneException('Mutation attempted before the 45-second window was opened.');
        }
        $deadline = $this->mutationStartedAt->copy()->addSeconds($this->deadlineSeconds);
        if (! Carbon::now()->isBefore($deadline)) {
            throw new ControlPlaneException('Mutation deadline expired before the first rename; aborting without live mutation.');
        }
    }

    private function assertMayPerformPostRename(PostRenameAction $action): void
    {
        if (! $this->firstRenameSucceeded) {
            throw new ControlPlaneException('Post-rename action '.$action->value.' attempted before the first rename succeeded.');
        }
        if ($this->heldFlock === null || ! $this->heldFlock->owned()) {
            throw new ControlPlaneException('Lost external flock during post-rename action '.$action->value.'; recovery required.');
        }
    }

    private function markFirstRenameSucceeded(): void
    {
        if ($this->heldFlock === null || ! $this->heldFlock->owned()) {
            throw new ControlPlaneException('Cannot mark first rename succeeded without the external flock.');
        }
        $this->firstRenameSucceeded = true;
    }

    private function acquireCacheLock(string $name, int $lease, string $label): Lock
    {
        $lock = Cache::lock($name, $lease);
        $timeout = (int) config('updater.mutation_lock_block_seconds', 10);

        if ($timeout <= 0) {
            if (! $lock->get()) {
                throw new ControlPlaneException("Another updater operation holds the {$label} lock.");
            }

            return $lock;
        }

        try {
            $lock->block($timeout);
        } catch (LockTimeoutException $e) {
            throw new ControlPlaneException("Timed out waiting for the {$label} lock.", 0, $e);
        }

        return $lock;
    }

    /**
     * The single shared mutation lock name used by v2 AND legacy. Not separately
     * configurable so the two paths can never diverge.
     */
    private function mutationLockName(): string
    {
        return (string) config('updater.mutation_lock', 'system-update');
    }

    private function legacyName(string $default): string
    {
        return (string) config('updater.v2.cache_lock', $default);
    }

    // ------------------------------------------------------------- Phase A

    private function phaseACheckActivate(int $updateId): bool
    {
        return DB::transaction(function () use ($updateId): bool {
            $update = $this->persistence->lockRow($updateId);
            $this->assertNotRecovery($update);
            $status = (string) $update->status;

            if ($status === LifecycleStatus::AWAITING_FRONTEND_START) {
                $this->reconcilePhase->reconcileRow($update);

                return false;
            }
            if ($status !== LifecycleStatus::AWAITING_FRONTEND_STOP) {
                $this->reconcilePhase->reconcileRow($update);

                return false;
            }

            return true;
        });
    }

    private function phaseACheckRollback(int $updateId): bool
    {
        return DB::transaction(function () use ($updateId): bool {
            $update = $this->persistence->lockRow($updateId);
            $this->assertNotRecovery($update);
            $status = (string) $update->status;

            if ($status === LifecycleStatus::AWAITING_ROLLBACK_START) {
                $this->reconcilePhase->reconcileRow($update);

                return false;
            }
            if ($status !== LifecycleStatus::AWAITING_ROLLBACK_STOP) {
                $this->reconcilePhase->reconcileRow($update);

                return false;
            }

            return true;
        });
    }

    // ------------------------------------------------------------- Phase B

    private function runCombinedCutover(int $updateId): void
    {
        $update = $this->persistence->loadRow($updateId);
        $operationId = $this->operationId($update);
        $entryStatus = (string) $update->status;
        $schema = SchemaLifecycle::fromConfig();

        try {
            match ($entryStatus) {
                LifecycleStatus::ACTIVATING_BACKEND => $this->activatePhase->backendWindow($updateId, $schema),
                LifecycleStatus::AWAITING_FRONTEND_STOP,
                LifecycleStatus::ACTIVATING_FRONTEND => $this->activatePhase->frontendSwapWindow($updateId, $schema),
                LifecycleStatus::AWAITING_NODE_RESTART,
                LifecycleStatus::AWAITING_FRONTEND_START,
                LifecycleStatus::SMOKE_TESTING => $this->verifyPhase->verifyFrontendWindow($updateId, $schema, false),
                LifecycleStatus::AWAITING_ROLLBACK_STOP,
                LifecycleStatus::ROLLING_BACK_FRONTEND => $this->rollbackPhase->combinedRollbackWindow($updateId, $schema),
                LifecycleStatus::AWAITING_ROLLBACK_START,
                LifecycleStatus::ROLLBACK_SMOKE_TESTING => $this->verifyPhase->verifyFrontendWindow($updateId, $schema, true),
                default => throw new ControlPlaneException(
                    "Cannot resume combined cutover in status {$entryStatus}.",
                ),
            };
        } catch (SchemaRecoveryRequired $failure) {
            $this->persistence->persistSchemaRecovery($updateId, $failure);

            throw $failure;
        } catch (\Throwable $failure) {
            $this->rollbackPhase->handleFailure($updateId, $schema, $entryStatus, $failure);

            throw $failure;
        }
    }

    // ----------------------------------------------------------- helpers

    /**
     * Build a NonceAuthority with the configured layout injected (used to
     * derive rollback/quarantine path bindings).
     */
    private function nonceAuthority(): NonceAuthority
    {
        return (new NonceAuthority)->withLayout($this->layout);
    }

    private function assertNotRecovery(SystemUpdate $update): void
    {
        if ((string) $update->status === LifecycleStatus::CUTOVER_RECOVERY_REQUIRED) {
            throw new ControlPlaneException('Update is in cutover_recovery_required; ordinary retry is refused.');
        }
        $op = $this->operationIdLoose($update);
        if ($op !== null && $this->recovery->isRequired($op)) {
            throw new ControlPlaneException('External recovery marker is set; ordinary retry is refused.');
        }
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

    private function operationId(SystemUpdate $update): string
    {
        $id = $this->operationIdLoose($update);
        if ($id === null) {
            throw new ControlPlaneException('Update has no operation_id.');
        }

        return $id;
    }

    private function operationIdLoose(SystemUpdate $update): ?string
    {
        $manifest = $this->manifest($update);
        $id = $manifest['operation_id'] ?? null;

        return is_string($id) && $id !== '' ? $id : null;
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
}
