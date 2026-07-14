<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use App\Models\SystemUpdate;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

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
    ) {}

    // --- Mutation-window state (replaces deleted Authority class) ---
    private ?ExternalFlock $heldFlock = null;

    private ?Lock $heldCacheLock = null;

    private ?Lock $heldLegacyLock = null;

    private ?Carbon $mutationStartedAt = null;

    private bool $firstRenameSucceeded = false;

    private ?Carbon $locksAcquiredAt = null;

    private int $leaseSeconds = 120;

    private int $deadlineSeconds = 45;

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
        $preflight = $this->loadRow($updateId);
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
            $this->completeClaimIfNeeded($updateId, $artifactPath);

            $claim = $this->phaseAClaimStage($updateId, $artifactPath);

            if ($claim['mode'] === 'reconcile') {
                $this->reconcileInsideTransaction($updateId);
                $update = $this->loadRow($updateId);
                $manifest = $this->manifest($update);

                return [
                    'operation_id' => (string) ($manifest['operation_id'] ?? $claim['operation_id']),
                    'stage_dir' => (string) ($manifest['stage_dir'] ?? ''),
                    'build_id' => (string) ($manifest['staged_build_id'] ?? ''),
                ];
            }

            try {
                return DB::transaction(fn () => $this->phaseBStage($updateId, $artifactPath));
            } catch (\Throwable $e) {
                $this->convergeWhileLocksHeld($updateId);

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
                    $update = $this->lockRow($updateId);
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
                DB::transaction(fn () => $this->performActivation($updateId));
            } catch (\Throwable $e) {
                $this->convergeWhileLocksHeld($updateId);

                throw $e;
            }

            $update = $this->loadRow($updateId);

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
                    $update = $this->lockRow($updateId);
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
                    $this->persistPreCutoverSchemaState(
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
            $update = $this->loadRow($updateId);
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
                'status' => (string) $this->loadRow($updateId)->status,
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
                    $update = $this->lockRow($updateId);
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
                DB::transaction(fn () => $this->performRollback($updateId));
            } catch (\Throwable $e) {
                $this->convergeWhileLocksHeld($updateId);

                throw $e;
            }

            $update = $this->loadRow($updateId);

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
                $update = $this->lockRow($updateId);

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
                $update = $this->loadRow($updateId);
                if ((string) $update->status === LifecycleStatus::AWAITING_FRONTEND_START) {
                    return;
                }
                if ((string) $update->status !== LifecycleStatus::AWAITING_FRONTEND_STOP
                    && (string) $update->status !== LifecycleStatus::ACTIVATING_FRONTEND) {
                    throw new ControlPlaneException('Cannot activate update in status '.$update->status.'; expected awaiting_frontend_stop.');
                }
            }

            try {
                DB::transaction(fn () => $this->performActivation($updateId));
            } catch (\Throwable $e) {
                $this->convergeWhileLocksHeld($updateId);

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
                $update = $this->loadRow($updateId);
                if ((string) $update->status === LifecycleStatus::AWAITING_ROLLBACK_START) {
                    return;
                }
                if ((string) $update->status !== LifecycleStatus::AWAITING_ROLLBACK_STOP
                    && (string) $update->status !== LifecycleStatus::ROLLING_BACK_FRONTEND) {
                    throw new ControlPlaneException('Cannot roll back update in status '.$update->status.'; expected awaiting_rollback_stop.');
                }
            }

            try {
                DB::transaction(fn () => $this->performRollback($updateId));
            } catch (\Throwable $e) {
                $this->convergeWhileLocksHeld($updateId);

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
        $this->pendingVerifyFailure = null;

        try {
            try {
                return DB::transaction(fn () => $this->performVerify($updateId));
            } catch (\Throwable $e) {
                $this->flushPendingVerifyFailure($updateId);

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
                $update = $this->lockRow($updateId);
                $this->assertNotRecovery($update);

                return $this->nonceAuthority()->validateResume($update, $phrase);
            });

            // Repair row/journal rollback-wait asymmetry before selecting a resume
            // path. The DB row is authoritative; journal-ahead pre-wait residue
            // fails closed to rollback instead of re-entering verification.
            if ($result['action'] === NonceAuthority::ACTION_CUTOVER) {
                $this->reconcileRollbackWaitEvidence($updateId);
            }

            // Continue the claimed action. Combined resume re-enters maintenance
            // outside a rollbackable DB transaction before reconciling durable state.
            if ($result['action'] === NonceAuthority::ACTION_CUTOVER) {
                $this->runCombinedCutover($updateId);
            } else {
                try {
                    if ($result['action'] === NonceAuthority::ACTION_ROLLBACK) {
                        DB::transaction(fn () => $this->performRollback($updateId));
                    } else {
                        DB::transaction(fn () => $this->performActivation($updateId));
                    }
                } catch (\Throwable $e) {
                    // FS work failed — converge to a resumable/recovery state, but
                    // this does NOT clear the claim. Re-throw so the operator sees it.
                    $this->convergeWhileLocksHeld($updateId);

                    throw $e;
                }
            }

            $update = $this->loadRow($updateId);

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
            return $this->reconcileInsideTransaction($updateId);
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

    private function markFirstRenameSucceeded(): void
    {
        if ($this->heldFlock === null || ! $this->heldFlock->owned()) {
            throw new ControlPlaneException('Cannot mark first rename succeeded without the external flock.');
        }
        $this->firstRenameSucceeded = true;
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

    /**
     * @return array{mode: string, operation_id: string}
     */
    private function phaseAClaimStage(int $updateId, string $artifactPath): array
    {
        // Step 1: durable pending claim (row, with op id + exact tuple) BEFORE
        // any identity marker or external journal write.
        $pending = DB::transaction(function () use ($updateId, $artifactPath): array {
            $update = $this->lockRow($updateId);
            $this->assertNotRecovery($update);
            $status = (string) $update->status;

            if ($this->hasOperation($update) && in_array($status, [
                LifecycleStatus::AWAITING_FRONTEND_STOP,
                LifecycleStatus::AWAITING_CUTOVER_NONCE,
            ], true)) {
                // Fully staged: revalidate exact pending/claimed tuple then reconcile.
                $this->assertExactTuple($this->operationId($update), $this->manifest($update), $artifactPath);

                return ['mode' => 'reconcile', 'operation_id' => $this->operationId($update), 'tuple' => null];
            }

            if ($this->hasOperation($update) && in_array($status, [
                LifecycleStatus::CLAIM_PENDING_IDENTITY,
                LifecycleStatus::CLAIMED,
                LifecycleStatus::STAGING_BACKEND,
                LifecycleStatus::STAGING_FRONTEND,
            ], true)) {
                // Resume: revalidate the exact tuple BEFORE Phase B. Missing CLAIMED
                // journal is completed by completeClaimIfNeeded before this path.
                $this->assertExactTuple($this->operationId($update), $this->manifest($update), $artifactPath);

                return ['mode' => 'resume', 'operation_id' => $this->operationId($update), 'tuple' => null];
            }

            if ($this->hasOperation($update)
                && ! in_array($status, array_merge(
                    [LifecycleStatus::CLAIM_PENDING_IDENTITY, LifecycleStatus::CLAIMED, LifecycleStatus::STAGING_FRONTEND, LifecycleStatus::QUEUED],
                    ['verifying', 'downloading', 'backing_up', 'installing'],
                ), true)) {
                return ['mode' => 'reconcile', 'operation_id' => $this->operationId($update), 'tuple' => null];
            }

            if (in_array($status, LifecycleStatus::terminal(), true)) {
                throw new ControlPlaneException("Cannot stage update in terminal status {$status}.");
            }

            $this->controlRoot->ensure();
            $this->controlRoot->resolve($this->layout);
            $this->layout->validate();

            $checksum = (string) ($update->checksum ?? '');
            if ($checksum === '') {
                throw new ControlPlaneException('Cannot claim stage operation without a verified artifact checksum.');
            }

            $operationId = $this->hasOperation($update) ? $this->operationId($update) : (string) Str::uuid();
            $tuple = $this->computeTuple($update, $artifactPath, $checksum, $operationId);

            // Pending claim: operation id + exact tuple committed before any
            // external write. Status reflects "claim started, identity pending".
            $manifest = $this->manifest($update);
            // Immutable pending snapshot — never regenerated from mutated current values.
            $pendingSnapshot = [
                'operation_id' => $operationId,
                'artifact_path' => $artifactPath,
                'artifact_checksum' => $checksum,
                'package_kind' => $tuple['package_kind'],
                'requires_updater_protocol' => $tuple['requires_updater_protocol'],
                'version' => $tuple['version'],
                'live_path' => $tuple['live_path'],
                'live_build_id' => $tuple['live_build_id'],
            ];
            $pendingSnapshot['tuple_digest'] = $this->canonicalPendingDigest($pendingSnapshot);
            $pendingSnapshot['manifest_digest'] = $this->canonicalManifestDigest(
                $pendingSnapshot['package_kind'],
                $pendingSnapshot['requires_updater_protocol'],
                $pendingSnapshot['version'],
            );

            $manifest['operation_id'] = $operationId;
            $manifest['artifact_path'] = $artifactPath;
            $manifest['artifact_checksum'] = $checksum;
            $manifest['manifest_digest'] = $pendingSnapshot['manifest_digest'];
            $manifest['tuple_digest'] = $pendingSnapshot['tuple_digest'];
            $manifest['live_build_id_at_stage'] = $tuple['live_build_id'];
            $manifest['live_path'] = $tuple['live_path'];
            $manifest['package_kind'] = $tuple['package_kind'];
            $manifest['requires_updater_protocol'] = $tuple['requires_updater_protocol'];
            $manifest['version'] = $tuple['version'];
            $manifest['pending_snapshot'] = $pendingSnapshot;
            $manifest['expected_bindings'] = [
                'artifact_path' => $artifactPath,
                'artifact_checksum' => $checksum,
                'live_build_id' => $tuple['live_build_id'],
            ];
            $manifest['phase'] = LifecycleStatus::CLAIM_PENDING_IDENTITY;
            $update->forceFill([
                'status' => LifecycleStatus::CLAIM_PENDING_IDENTITY,
                'manifest' => $manifest,
                'artifact_path' => $artifactPath,
                'checksum' => $checksum,
            ])->save();

            return ['mode' => 'stage', 'operation_id' => $operationId, 'tuple' => $tuple];
        });

        if ($pending['mode'] === 'reconcile' || $pending['mode'] === 'resume') {
            if ($pending['mode'] === 'reconcile') {
                $this->completeClaimIfNeeded($updateId, $artifactPath);
            }

            return ['mode' => $pending['mode'] === 'resume' ? 'stage' : 'reconcile', 'operation_id' => $pending['operation_id']];
        }

        // Step 2: under the same mutation authority, capture/create + fsync the
        // prior-live identity marker.
        $operationId = $pending['operation_id'];
        $tuple = $pending['tuple'];
        $priorLive = $this->resolvePriorLiveIdentity($operationId, $tuple['live_build_id']);

        // Step 3: commit the complete exact CLAIMED tuple (with prior identity).
        // Step 4: append the external CLAIMED journal — only AFTER the row claim.
        $this->completeClaim($updateId, $artifactPath, $tuple, $priorLive);

        return ['mode' => 'stage', 'operation_id' => $operationId];
    }

    /**
     * Resume a pending/claimed operation from immutable snapshots only.
     * Never regenerates the pending/claimed snapshot from mutated current values.
     * Missing CLAIMED journal is repaired from the immutable claimed snapshot only.
     */
    private function completeClaimIfNeeded(int $updateId, string $artifactPath): void
    {
        $update = $this->loadRow($updateId);
        if (! $this->hasOperation($update)) {
            return;
        }

        $status = (string) $update->status;
        if (! in_array($status, [
            LifecycleStatus::CLAIM_PENDING_IDENTITY,
            LifecycleStatus::CLAIMED,
            LifecycleStatus::STAGING_BACKEND,
            LifecycleStatus::STAGING_FRONTEND,
            LifecycleStatus::AWAITING_FRONTEND_STOP,
            LifecycleStatus::AWAITING_CUTOVER_NONCE,
        ], true)) {
            return;
        }

        $operationId = $this->operationId($update);
        $manifest = $this->manifest($update);

        // Compare caller/current row against the immutable pending snapshot.
        $this->assertMatchesPendingSnapshot($manifest, $artifactPath, $update);

        if ($this->journal->hasPhase($operationId, JournalPhase::CLAIMED)) {
            $this->assertExactTuple($operationId, $manifest, $artifactPath, requireClaimedJournal: true);

            return;
        }

        // Missing CLAIMED journal: repair only from immutable claimed snapshot if present,
        // else complete claim from pending snapshot + already-captured prior identity.
        $claimedSnap = is_array($manifest['claimed_snapshot'] ?? null) ? $manifest['claimed_snapshot'] : null;
        if ($claimedSnap !== null) {
            $this->assertMatchesClaimedSnapshot($manifest, $artifactPath, $update);
            $this->journal->append($operationId, JournalPhase::CLAIMED, $claimedSnap);

            return;
        }

        $pending = is_array($manifest['pending_snapshot'] ?? null) ? $manifest['pending_snapshot'] : null;
        if ($pending === null) {
            throw new ControlPlaneException('Missing immutable pending_snapshot; cannot resume claim.');
        }
        $priorLive = is_array($manifest['prior_live_identity'] ?? null) ? $manifest['prior_live_identity'] : null;
        if ($priorLive === null) {
            // Capture prior identity now using pending live build — still under same locks.
            $priorLive = $this->resolvePriorLiveIdentity($operationId, (string) $pending['live_build_id']);
        }
        $this->completeClaim($updateId, (string) $pending['artifact_path'], $pending, $priorLive);
    }

    /**
     * Persist the exact claimed snapshot including the full prior identity record
     * and recompute its canonical digest. CLAIMED journal gets the same snapshot.
     *
     * @param  array<string, mixed>  $tuple  Immutable pending fields
     * @param  array<string, mixed>  $priorLive  Full prior identity record
     */
    private function completeClaim(int $updateId, string $artifactPath, array $tuple, array $priorLive): void
    {
        $this->assertFullIdentityRecord($priorLive, 'prior_live_identity');
        $operationId = (string) ($tuple['operation_id'] ?? '');
        if ($operationId === '') {
            throw new ControlPlaneException('Cannot complete claim without an operation id.');
        }
        if ((string) ($tuple['artifact_path'] ?? '') === '' || ! hash_equals((string) $tuple['artifact_path'], $artifactPath)) {
            throw new ControlPlaneException('Claim artifact path mismatch against pending snapshot.');
        }

        $claimed = [
            'operation_id' => $operationId,
            'artifact_path' => (string) $tuple['artifact_path'],
            'artifact_checksum' => (string) $tuple['artifact_checksum'],
            'package_kind' => $tuple['package_kind'],
            'requires_updater_protocol' => $tuple['requires_updater_protocol'],
            'version' => $tuple['version'],
            'live_path' => (string) ($tuple['live_path'] ?? $this->layout->frontendPath()),
            'live_build_id' => (string) $tuple['live_build_id'],
            'prior_live_identity' => $priorLive,
        ];
        $claimed['tuple_digest'] = $this->canonicalClaimedDigest($claimed);
        $claimed['manifest_digest'] = $this->canonicalManifestDigest(
            $claimed['package_kind'],
            $claimed['requires_updater_protocol'],
            $claimed['version'],
        );

        DB::transaction(function () use ($updateId, $artifactPath, $claimed, $priorLive): void {
            $update = $this->lockRow($updateId);
            $manifest = $this->manifest($update);
            $manifest['operation_id'] = $claimed['operation_id'];
            $manifest['artifact_path'] = $claimed['artifact_path'];
            $manifest['artifact_checksum'] = $claimed['artifact_checksum'];
            $manifest['manifest_digest'] = $claimed['manifest_digest'];
            $manifest['tuple_digest'] = $claimed['tuple_digest'];
            $manifest['live_build_id_at_stage'] = $claimed['live_build_id'];
            $manifest['live_path'] = $claimed['live_path'];
            $manifest['prior_live_identity'] = $priorLive;
            $manifest['package_kind'] = $claimed['package_kind'];
            $manifest['requires_updater_protocol'] = $claimed['requires_updater_protocol'];
            $manifest['version'] = $claimed['version'];
            $manifest['claimed_snapshot'] = $claimed;
            $manifest['phase'] = LifecycleStatus::CLAIMED;
            // Keep pending_snapshot immutable for audit/resume comparison.
            $update->forceFill([
                'status' => LifecycleStatus::CLAIMED,
                'manifest' => $manifest,
                'artifact_path' => $artifactPath,
                'checksum' => $claimed['artifact_checksum'],
            ])->save();
        });

        if (! $this->journal->hasPhase($claimed['operation_id'], JournalPhase::CLAIMED)) {
            $this->journal->append($claimed['operation_id'], JournalPhase::CLAIMED, $claimed);
        }
    }

    private function phaseACheckActivate(int $updateId): bool
    {
        return DB::transaction(function () use ($updateId): bool {
            $update = $this->lockRow($updateId);
            $this->assertNotRecovery($update);
            $status = (string) $update->status;

            if ($status === LifecycleStatus::AWAITING_FRONTEND_START) {
                $this->reconcileRow($update);

                return false;
            }
            if ($status !== LifecycleStatus::AWAITING_FRONTEND_STOP) {
                $this->reconcileRow($update);

                return false;
            }

            return true;
        });
    }

    private function phaseACheckRollback(int $updateId): bool
    {
        return DB::transaction(function () use ($updateId): bool {
            $update = $this->lockRow($updateId);
            $this->assertNotRecovery($update);
            $status = (string) $update->status;

            if ($status === LifecycleStatus::AWAITING_ROLLBACK_START) {
                $this->reconcileRow($update);

                return false;
            }
            if ($status !== LifecycleStatus::AWAITING_ROLLBACK_STOP) {
                $this->reconcileRow($update);

                return false;
            }

            return true;
        });
    }

    // ------------------------------------------------------------- Phase B

    /**
     * @return array{operation_id: string, stage_dir: string, build_id: string}
     */
    private function phaseBStage(int $updateId, string $artifactPath): array
    {
        $update = $this->lockRow($updateId);
        $status = (string) $update->status;
        if (! in_array($status, [
            LifecycleStatus::CLAIMED,
            LifecycleStatus::STAGING_BACKEND,
            LifecycleStatus::STAGING_FRONTEND,
        ], true)) {
            throw new ControlPlaneException("Cannot stage filesystem from status {$status}.");
        }

        $manifest = $this->manifest($update);
        $operationId = (string) $manifest['operation_id'];
        // Exact claimed tuple + artifact path; missing CLAIMED never disables this.
        $this->assertExactTuple($operationId, $manifest, $artifactPath, requireClaimedJournal: true);

        $this->startMutationWindow();
        $live = $this->layout->frontendPath();
        $stageDir = $this->frontendStageDir($operationId);
        $liveBuild = $this->validator->readBuildId($live);

        // Reuse runs the FULL stage validator again; any drift forces rebuild.
        if ($this->canReuseValidatedStage($operationId, $stageDir, $manifest, $liveBuild)) {
            $buildId = (string) $manifest['staged_build_id'];
            $stageIdentity = $manifest['stage_identity'] ?? null;
            if (! is_array($stageIdentity) || ! $this->identities->matchesRecord($stageDir, $stageIdentity)) {
                // Missing or drifted identity — fall through to rebuild.
            } else {
                if ((string) $update->status !== LifecycleStatus::AWAITING_CUTOVER_NONCE) {
                    $update->forceFill(['status' => LifecycleStatus::AWAITING_CUTOVER_NONCE])->save();
                }

                return ['operation_id' => $operationId, 'stage_dir' => $stageDir, 'build_id' => $buildId];
            }
        }

        if (is_dir($stageDir)) {
            $this->journal->append($operationId, JournalPhase::PREFLIGHTED, ['reason' => 'rebuild_incomplete_stage', 'stage' => $stageDir]);
            $this->deleteTree($stageDir);
        }

        $this->journal->append($operationId, JournalPhase::PREFLIGHTED, [
            'update_id' => $update->id,
            'version' => $update->version,
            'live' => $live,
            'stage' => $stageDir,
            'live_build_id' => $liveBuild,
        ]);

        $update->forceFill(['status' => LifecycleStatus::STAGING_BACKEND])->save();
        $backendStageDir = $this->stageCombinedBackend($operationId, $artifactPath, $manifest, $update);

        $update->forceFill(['status' => LifecycleStatus::STAGING_FRONTEND])->save();
        $this->extractFrontend($artifactPath, $stageDir, $update);

        $validated = $this->validator->validate($stageDir, $live);
        $buildId = $validated['build_id'];

        $this->identities->record($stageDir, DirectoryRole::Stage, $operationId, $buildId, [
            'update_id' => $update->id,
            'version' => $update->version,
        ]);

        $this->journal->append($operationId, JournalPhase::STAGE_VALIDATED, [
            'build_id' => $buildId,
            'stage' => $stageDir,
            'required_files' => $validated['required_files'],
        ]);
        $this->journal->append($operationId, JournalPhase::AWAITING_FRONTEND_STOP, ['build_id' => $buildId]);
        $this->journal->append($operationId, LifecycleStatus::AWAITING_CUTOVER_NONCE, ['build_id' => $buildId]);

        $manifest = $this->manifest($update);
        $manifest['stage_dir'] = $stageDir;
        $manifest['staged_build_id'] = $buildId;
        $manifest['stage_identity'] = $this->identities->identify($stageDir);
        $manifest['backend_stage_dir'] = $backendStageDir;
        $manifest['backend_stage_identity'] = $this->identities->identify($backendStageDir);
        $manifest['frontend_restart_required'] = true;
        $manifest['driver'] = 'cpanel-v2';
        $manifest['phase'] = 'stage_validated';
        $update->forceFill(['status' => LifecycleStatus::AWAITING_CUTOVER_NONCE, 'manifest' => $manifest])->save();
        $update->appendLog('Combined package staged; awaiting cutover nonce.', [
            'operation_id' => $operationId,
            'stage_dir' => $stageDir,
            'build_id' => $buildId,
        ]);

        return ['operation_id' => $operationId, 'stage_dir' => $stageDir, 'build_id' => $buildId];
    }

    private function runCombinedCutover(int $updateId): void
    {
        $update = $this->loadRow($updateId);
        $operationId = $this->operationId($update);
        $entryStatus = (string) $update->status;
        $schema = SchemaLifecycle::fromConfig();

        try {
            match ($entryStatus) {
                LifecycleStatus::ACTIVATING_BACKEND => $this->performBackendWindow($updateId, $schema),
                LifecycleStatus::AWAITING_FRONTEND_STOP,
                LifecycleStatus::ACTIVATING_FRONTEND => $this->performFrontendSwapWindow($updateId, $schema),
                LifecycleStatus::AWAITING_NODE_RESTART,
                LifecycleStatus::AWAITING_FRONTEND_START,
                LifecycleStatus::SMOKE_TESTING => $this->performFrontendVerifyWindow($updateId, $schema, false),
                LifecycleStatus::AWAITING_ROLLBACK_STOP,
                LifecycleStatus::ROLLING_BACK_FRONTEND => $this->performCombinedRollbackWindow($updateId, $schema),
                LifecycleStatus::AWAITING_ROLLBACK_START,
                LifecycleStatus::ROLLBACK_SMOKE_TESTING => $this->performFrontendVerifyWindow($updateId, $schema, true),
                default => throw new ControlPlaneException(
                    "Cannot resume combined cutover in status {$entryStatus}.",
                ),
            };
        } catch (SchemaRecoveryRequired $failure) {
            $this->persistSchemaRecovery($updateId, $failure);

            throw $failure;
        } catch (\Throwable $failure) {
            $this->handleCombinedFailure($updateId, $schema, $entryStatus, $failure);

            throw $failure;
        }
    }

    private function performBackendWindow(int $updateId, SchemaLifecycle $schema): void
    {
        $update = $this->loadRow($updateId);
        $operationId = $this->operationId($update);
        $state = $this->schemaState($update);

        $schema->enterMaintenance($operationId, $state->targetBatch);
        if (! $this->journal->hasPhase($operationId, JournalPhase::MAINTENANCE_ENTERED)) {
            $this->journal->append($operationId, JournalPhase::MAINTENANCE_ENTERED, ['window' => 'backend']);
        }

        // F7: Validate both frontend and backend staged identities before any
        // backend rename. Previously only backend_stage_identity was checked
        // here; the frontend stage identity was not revalidated until after
        // backend swap/migrate/probe.
        $this->assertCombinedResumeIdentities($update);

        $this->performBackendCutover($updateId, $schema, $state);

        // Backend probes run only after Laravel is up, while Node still serves the
        // old frontend. This is the approved brief up-gap.
        if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_PROBED)) {
            $schema->leaveMaintenance($operationId, $state->targetBatch);
            // F6: Test-only fault injection at the post-up probe call site.
            // Production BackendProbe bypass restrictions are NOT weakened;
            // this hook only throws when armed in the testing environment.
            FaultInjection::maybeThrow('before_backend_probe');
            $probeResults = (new BackendProbe)->probe();
            $this->journal->append($operationId, JournalPhase::BACKEND_PROBED, $probeResults);
            $this->persistBackendProbeResults($updateId, $probeResults);
        }

        $update = $this->loadRow($updateId);
        $this->writeCombinedReceipt($update, $this->schemaState($update));

        // Start the second maintenance window while Node is still up, then release
        // locks and wait for the operator to stop Node.
        $schema->enterMaintenance($operationId, $state->targetBatch);
        DB::transaction(function () use ($updateId): void {
            $update = $this->lockRow($updateId);
            $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
            $this->journal->append(
                $this->operationId($update),
                JournalPhase::AWAITING_FRONTEND_STOP,
                ['reason' => 'backend_window_complete'],
            );
        });
    }

    private function performBackendCutover(
        int $updateId,
        SchemaLifecycle $schema,
        SchemaMigrationState $state,
    ): void {
        $update = $this->loadRow($updateId);
        $operationId = $this->operationId($update);
        $manifest = $this->manifest($update);
        $backend = is_array($manifest['backend'] ?? null) ? $manifest['backend'] : [];
        $backendStage = (string) ($manifest['backend_stage_dir'] ?? '');
        $backendIdentity = $manifest['backend_stage_identity'] ?? null;
        if ($backendStage === '' || ! is_array($backendIdentity)) {
            throw new ControlPlaneException('Combined backend stage identity is missing; refusing cutover.');
        }

        // validateResume deliberately does not re-check member bindings. Always
        // evaluate the exact staged record on every pre-rename resume, regardless
        // of whether backend_prior_identity was already persisted.
        $backendMoved = $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE);
        $backendStageMatches = $this->identities->matchesRecord($backendStage, $backendIdentity);
        if (! $backendMoved && is_dir($backendStage) && ! $backendStageMatches) {
            throw new ControlPlaneException('Combined backend stage identity drifted before cutover.');
        }

        $backendPriorIdentity = $manifest['backend_prior_identity'] ?? null;
        if (! is_array($backendPriorIdentity)) {
            $snapshotDir = dirname($this->layout->backendPath()).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
            if (is_dir($snapshotDir)) {
                // Once the first rename may have occurred, the snapshot cannot
                // authenticate itself. An independently persisted prior identity
                // is mandatory; missing evidence requires operator recovery.
                $this->markRecoveryRow(
                    $update,
                    $operationId,
                    'backend_prior_identity_missing_after_rename',
                    'Backend prior identity is missing after snapshot creation.',
                    ['snapshot' => $snapshotDir],
                );

                throw new ControlPlaneException('Backend prior identity is missing after the rename boundary; recovery required.');
            }
            if (! is_dir($backendStage)
                || ! $this->identities->matchesRecord($backendStage, $backendIdentity)) {
                throw new ControlPlaneException('Combined backend stage identity drifted before prior-live capture.');
            }
            $backendPriorIdentity = $this->identities->captureOrCreate(
                $this->layout->backendPath(),
                DirectoryRole::Live,
                $operationId,
                (string) config('updater.current_version', '0.0.0'),
                ['prior_live_for' => $operationId],
            );
            $manifest['backend_prior_identity'] = $backendPriorIdentity;
            $update->forceFill(['manifest' => $manifest])->save();
        }

        $observed = $schema->reconcileAppliedState($state);
        if ($observed->hasAppliedMigrations()) {
            $state = $observed;
            $this->persistSchemaState($updateId, $state, JournalPhase::BACKEND_MIGRATED);
            if ($state->appliedMigrations !== $state->declaredMigrations) {
                throw new ControlPlaneException('Observed partial migration batch requires whole-operation rollback.');
            }
        }

        if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE)) {
            $stageExists = is_dir($backendStage);

            if (! $stageExists) {
                $liveMatchesStage = $this->identities->matchesRecord($this->layout->backendPath(), $backendIdentity);
                if (! $liveMatchesStage) {
                    throw new ControlPlaneException('Combined backend stage identity drifted before rename.');
                }
                // A/F4 + Fixup 07#1: Crash after the second rename but before
                // the durable BACKEND_MOVED_TO_LIVE phase. Stage-missing +
                // live=new is not enough: require snapshot=old by exact
                // recorded identity before routing through
                // reconcileCombinedSwap's strict shape. When the manifest
                // snapshot field is missing (legacy row, mid-cutover crash
                // before first persistence) derive it from the snapshot dir
                // itself and persist before calling reconcileCombinedSwap so
                // the snapshot identity parameter is never null.
                $snapshotDir = dirname($this->layout->backendPath()).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
                $snapshotIdentity = $manifest['backend_snapshot_identity'] ?? null;
                if (is_array($snapshotIdentity) && ! $this->sameIdentity($backendPriorIdentity, $snapshotIdentity)) {
                    $this->markRecoveryRow(
                        $update,
                        $operationId,
                        'backend_snapshot_identity_mismatch',
                        'Backend snapshot identity differs from prior-live identity during stage-missing resume.',
                        ['snapshot' => $snapshotDir],
                    );

                    throw new ControlPlaneException('Backend snapshot identity drifted on stage-missing resume.');
                }

                if (! is_dir($snapshotDir)
                    || ! $this->identities->matchesRecord($snapshotDir, $backendPriorIdentity)) {
                    $this->markRecoveryRow(
                        $update,
                        $operationId,
                        'backend_snapshot_missing_or_tampered',
                        'Backend snapshot is missing or tampered during stage-missing resume.',
                        ['snapshot' => $snapshotDir],
                    );

                    throw new ControlPlaneException('Backend snapshot is missing or tampered on stage-missing resume.');
                }

                if (! is_array($snapshotIdentity)) {
                    $snapshotIdentity = $this->identities->identify($snapshotDir);
                    if (! is_array($snapshotIdentity)
                        || ! $this->sameIdentity($backendPriorIdentity, $snapshotIdentity)) {
                        $this->markRecoveryRow(
                            $update,
                            $operationId,
                            'backend_snapshot_identity_derive_failed',
                            'Derived snapshot identity does not equal recorded prior-live identity.',
                            ['snapshot' => $snapshotDir],
                        );

                        throw new ControlPlaneException('Backend snapshot identity could not be derived to equal prior-live identity.');
                    }
                    $manifest['backend_snapshot_identity'] = $snapshotIdentity;
                    $manifest['backend_snapshot_dir'] = $snapshotDir;
                    $update->forceFill(['manifest' => $manifest])->save();
                }

                BootstrapService::fromConfig()->reconcileCombinedSwap(
                    $operationId,
                    $backendStage,
                    $backendIdentity,
                    $snapshotIdentity,
                );
                $update = $this->loadRow($updateId);
                $manifest = $this->manifest($update);
                $manifest['backend_snapshot_dir'] = $snapshotDir;
                if (! is_array($manifest['backend_snapshot_identity'] ?? null)) {
                    $manifest['backend_snapshot_identity'] = $snapshotIdentity;
                }
                if (! is_array($manifest['backend_activated_identity'] ?? null)) {
                    $manifest['backend_activated_identity'] = $this->identities->identify($this->layout->backendPath());
                }
                $update->forceFill(['manifest' => $manifest])->save();
            } else {
                if (! $this->identities->matchesRecord($backendStage, $backendIdentity)) {
                    throw new ControlPlaneException('Combined backend stage identity drifted before rename.');
                }
                $this->startMutationWindow();
                $this->assertMayMutate();
                $bootstrap = BootstrapService::fromConfig();
                $snapshotDir = dirname($this->layout->backendPath()).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
                $snapshotIdentity = $manifest['backend_snapshot_identity'] ?? null;
                if (is_dir($snapshotDir) && ! is_array($snapshotIdentity)) {
                    if (! $this->identities->matchesRecord($snapshotDir, $backendPriorIdentity)) {
                        $this->markRecoveryRow(
                            $update,
                            $operationId,
                            'backend_snapshot_identity_mismatch',
                            'Backend snapshot identity does not exact-match recorded prior live identity.',
                            ['snapshot' => $snapshotDir],
                        );

                        throw new ControlPlaneException('Backend snapshot identity does not match recorded prior live identity.');
                    }
                    $snapshotIdentity = $this->identities->identify($snapshotDir);
                    if (! is_array($snapshotIdentity)) {
                        throw new ControlPlaneException('Backend snapshot identity is missing after exact verification.');
                    }
                    $manifest['backend_snapshot_identity'] = $snapshotIdentity;
                    $manifest['backend_snapshot_dir'] = $snapshotDir;
                    $update->forceFill(['manifest' => $manifest])->save();
                }
                $swap = is_array($snapshotIdentity)
                    ? $bootstrap->reconcileCombinedSwap(
                        $operationId,
                        $backendStage,
                        $backendIdentity,
                        $snapshotIdentity,
                    )
                    : $bootstrap->swap(
                        $operationId,
                        $backendStage,
                        BackendOperationPurpose::CombinedCutover,
                    );
                $update = $this->loadRow($updateId);
                $manifest = $this->manifest($update);
                $manifest['backend_snapshot_dir'] = $swap['snapshot'];
                $manifest['backend_snapshot_identity'] = $this->identities->identify($swap['snapshot']);
                $manifest['backend_activated_identity'] = $this->identities->identify($swap['live']);
                $update->forceFill(['manifest' => $manifest])->save();
            }
        } else {
            $this->assertLiveBackendIdentity($update, $backendIdentity, $backendPriorIdentity);
        }

        $bootstrap = BootstrapService::fromConfig();
        if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_POST_SWAP_VALIDATED)) {
            $manifest = $this->manifest($this->loadRow($updateId));
            $bootstrap->postSwapValidation($operationId, $manifest);
        }
        if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_CACHES_REGENERATED)) {
            $bootstrap->regenerateCaches($operationId);
        }
        if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MIGRATED)) {
            if ($state->migrates) {
                $state = $schema->migrate($operationId, $state, leaveMaintenance: false);
            }
            $this->persistSchemaState($updateId, $state, JournalPhase::BACKEND_MIGRATED);
        }
    }

    /**
     * @param  array<string, mixed>  $backendIdentity
     * @param  array<string, mixed>  $backendPriorIdentity
     */
    private function assertLiveBackendIdentity(
        SystemUpdate $update,
        array $backendIdentity,
        array $backendPriorIdentity,
    ): void {
        $operationId = $this->operationId($update);
        $manifest = $this->manifest($update);
        $activatedIdentity = $manifest['backend_activated_identity'] ?? null;
        if (! is_array($activatedIdentity)) {
            $activatedIdentity = $this->identities->identify($this->layout->backendPath());
            if (! is_array($activatedIdentity)
                || ! $this->sameIdentity($backendIdentity, $activatedIdentity)) {
                throw new ControlPlaneException('Live backend identity is missing or drifted on resume.');
            }
            $snapshotDir = dirname($this->layout->backendPath()).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
            $snapshotIdentity = $this->identities->identify($snapshotDir);
            if (! is_array($snapshotIdentity)
                || ! $this->sameIdentity($backendPriorIdentity, $snapshotIdentity)) {
                throw new ControlPlaneException('Backend snapshot identity is missing or drifted on resume.');
            }
            $manifest['backend_activated_identity'] = $activatedIdentity;
            $manifest['backend_snapshot_dir'] = $snapshotDir;
            $manifest['backend_snapshot_identity'] = $snapshotIdentity;
            $update->forceFill(['manifest' => $manifest])->save();
        } elseif (! $this->identities->matchesRecord($this->layout->backendPath(), $activatedIdentity)) {
            throw new ControlPlaneException('Live backend identity is missing or drifted on resume.');
        }
    }

    private function performFrontendSwapWindow(int $updateId, SchemaLifecycle $schema): void
    {
        $update = $this->loadRow($updateId);
        $operationId = $this->operationId($update);
        $state = $this->schemaState($update);

        // The up-gap crash may have left Laravel up. Re-enter maintenance on every
        // resume before validating identities or renaming either frontend tree.
        $schema->enterMaintenance($operationId, $state->targetBatch);
        // Fixup 07#4: At the frontend window, a missing frontend stage can be a
        // valid second-rename crash state. Keep exact identity validation when
        // the stage exists, but let journal+filesystem reconciliation classify
        // the missing-stage topology instead of rejecting it preemptively.
        $this->assertCombinedResumeIdentities($update, requireFrontendStage: false);

        $frontendStage = (string) ($this->manifest($update)['stage_dir'] ?? '');
        if ($frontendStage === '' || ! is_dir($frontendStage)) {
            $reconciled = $this->reconcileInsideTransaction($updateId);
            if ($reconciled['status'] === LifecycleStatus::AWAITING_NODE_RESTART) {
                return;
            }
            if ($reconciled['status'] === LifecycleStatus::CUTOVER_RECOVERY_REQUIRED) {
                throw new ControlPlaneException('Frontend second-rename crash topology could not be reconciled; recovery required.');
            }
        }

        try {
            DB::transaction(function () use ($updateId): void {
                $update = $this->lockRow($updateId);
                $update->forceFill(['status' => LifecycleStatus::ACTIVATING_FRONTEND])->save();
                $this->performActivation(
                    $updateId,
                    LifecycleStatus::AWAITING_NODE_RESTART,
                    JournalPhase::AWAITING_NODE_RESTART,
                );
            });
        } catch (\Throwable $failure) {
            $this->convergeWhileLocksHeld($updateId);
            throw $failure;
        }
    }

    private function reconcileRollbackWaitEvidence(int $updateId): void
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

    private function persistRollbackWaitRow(int $updateId, string $error): string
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
    private function appendRollbackWaitPhase(string $operationId, string $reason, array $payload = []): void
    {
        if (! $this->journal->hasPhase($operationId, JournalPhase::AWAITING_ROLLBACK_STOP)) {
            $this->journal->append(
                $operationId,
                JournalPhase::AWAITING_ROLLBACK_STOP,
                array_merge(['reason' => $reason], $payload),
            );
        }
    }

    private function performFrontendVerifyWindow(
        int $updateId,
        SchemaLifecycle $schema,
        bool $isRollback,
    ): void {
        $update = $this->loadRow($updateId);
        $operationId = $this->operationId($update);
        $state = $this->schemaState($update);

        // B1: artisan up precedes StartVerifier. The site is live during
        // verification. On verify failure, maintenance is re-entered before
        // transitioning to AWAITING_ROLLBACK_STOP (T3).
        $schema->leaveMaintenance($operationId, $state->targetBatch);
        // Fixup 07#5: test-only generic verify-window failure after Laravel is
        // UP but before StartVerifier/direct failure handling begins.
        FaultInjection::maybeThrow('after_frontend_verify_window_up');

        if (! $isRollback && (string) $update->status === LifecycleStatus::AWAITING_NODE_RESTART) {
            DB::transaction(function () use ($updateId): void {
                $update = $this->lockRow($updateId);
                $this->assertStatus($update, LifecycleStatus::AWAITING_NODE_RESTART);
                $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_START])->save();
                if (! $this->journal->hasPhase($this->operationId($update), JournalPhase::AWAITING_FRONTEND_START)) {
                    $this->journal->append(
                        $this->operationId($update),
                        JournalPhase::AWAITING_FRONTEND_START,
                        ['reason' => 'node_started'],
                    );
                }
            });
        }

        $update = $this->loadRow($updateId);
        $manifest = $this->manifest($update);
        try {
            $result = is_array($manifest['verification'] ?? null)
                ? $manifest['verification']
                : $this->verifyCombinedFrontend($updateId, $isRollback);
        } catch (\Throwable $failure) {
            // E/B1/T3: re-enter maintenance BEFORE the rollback-wait row/journal
            // becomes durable. A crash after persistence therefore cannot leave
            // the failed new code publicly reachable.
            $schema->enterMaintenance($operationId, $state->targetBatch);
            if ($isRollback) {
                DB::transaction(function () use ($updateId, $failure): void {
                    $failureUpdate = $this->lockRow($updateId);
                    $this->markRecoveryRow(
                        $failureUpdate,
                        $this->operationId($failureUpdate),
                        'combined_rollback_verify_failed',
                        $failure->getMessage(),
                    );
                });
            } else {
                $failureOperationId = $this->persistRollbackWaitRow($updateId, $failure->getMessage());
                $this->appendRollbackWaitPhase($failureOperationId, 'combined_frontend_verify_failed');
                FaultInjection::maybeThrow('after_verify_failure_wait_persisted');
            }

            throw $failure;
        }
        if (! is_array($manifest['verification'] ?? null)) {
            DB::transaction(function () use ($updateId, $result): void {
                $update = $this->lockRow($updateId);
                $manifest = $this->manifest($update);
                $manifest['verification'] = $result;
                $update->forceFill(['manifest' => $manifest])->save();
            });
        }

        // F8/M1: Receipt is refreshed BEFORE the terminal commit so a crash in
        // the gap cannot leave a terminal row with a stale receipt. M1 makes
        // this pre-terminal write best-effort: verification has already
        // passed, so the cutover succeeded — a receipt-write failure (disk
        // full, control-root permissions drift, SQL error) must NOT strand
        // the row in a non-terminal lifecycle. Journal the failure for T09
        // reconstruction and always proceed; the post-commit refresh below
        // gets a second chance, and the journal remains authoritative.
        try {
            $this->writeCombinedReceipt($this->loadRow($updateId), $state);
        } catch (\Throwable $receiptFailure) {
            $receiptUpdate = $this->loadRow($updateId);
            $receiptOperationId = $this->operationIdLoose($receiptUpdate) ?? 'unknown-'.$updateId;
            try {
                $this->journal->append($receiptOperationId, 'receipt_write_failed', [
                    'stage' => 'pre_terminal',
                    'error' => $receiptFailure->getMessage(),
                ]);
            } catch (\Throwable) {
                // Journal write also failed — nothing else to do here. The
                // terminal commit below still lands the row; the operator
                // observes the missing receipt via the audit trail.
            }
        }

        FaultInjection::maybeThrow('after_combined_maintenance_exit');

        DB::transaction(function () use ($updateId, $isRollback, $result): void {
            $update = $this->lockRow($updateId);
            $manifest = $this->manifest($update);
            $terminal = $isRollback ? LifecycleStatus::ROLLED_BACK : LifecycleStatus::COMPLETED;
            $phase = $isRollback ? JournalPhase::ROLLED_BACK : JournalPhase::COMPLETED;
            $update->forceFill([
                'status' => $terminal,
                'finished_at' => now(),
                'error' => $isRollback ? 'combined_cutover_rolled_back' : null,
                'manifest' => $manifest,
            ])->save();
            if (! $this->journal->hasPhase($this->operationId($update), $phase)) {
                $this->journal->append($this->operationId($update), $phase, $result);
            }
        });

        // F8: Refresh the receipt after the terminal commit so the final
        // journal phases (COMPLETED/ROLLED_BACK) are included. The pre-commit
        // write ensures a crash cannot leave a terminal row without a receipt;
        // this refresh ensures the receipt is complete on the happy path.
        //
        // L3: BEST-EFFORT; journal is truth. This refresh has no retry. If it
        // throws (disk full, control-root permissions, OOM) the on-disk receipt
        // stays at the pre-commit version (every phase except the terminal
        // one). The row is already terminal so no resume path re-runs
        // performFrontendVerifyWindow — the stale receipt is permanent. The
        // external journal still has the terminal phase; T09 reconstruction
        // cross-checks it, and handleCombinedFailure's verification-passed
        // branch returns silently so the throw does not strand the row.
        $this->writeCombinedReceipt($this->loadRow($updateId), $state);
    }

    /**
     * @return array{build_id: string, homepage_ok: bool, asset_ok: bool, route_cache_ok: bool, served_build_verified: bool}
     */
    private function verifyCombinedFrontend(int $updateId, bool $isRollback): array
    {
        DB::transaction(function () use ($updateId, $isRollback): void {
            $update = $this->lockRow($updateId);
            $expected = $isRollback
                ? LifecycleStatus::AWAITING_ROLLBACK_START
                : LifecycleStatus::AWAITING_FRONTEND_START;
            $this->assertStatus($update, $expected);
            $update->forceFill([
                'status' => $isRollback
                    ? LifecycleStatus::ROLLBACK_SMOKE_TESTING
                    : LifecycleStatus::SMOKE_TESTING,
            ])->save();
            $this->journal->append(
                $this->operationId($update),
                $isRollback ? JournalPhase::ROLLBACK_SMOKE_TESTING : JournalPhase::SMOKE_TESTING,
                [],
            );
        });

        $update = $this->loadRow($updateId);
        $manifest = $this->manifest($update);
        $expectedBuild = $isRollback
            ? (string) ($manifest['live_build_id_at_stage'] ?? '')
            : (string) ($manifest['activated_build_id'] ?? $manifest['staged_build_id'] ?? '');

        try {
            // E: test-only verifier failure at the real StartVerifier call site.
            // No-op unless armed in app()->environment('testing').
            FaultInjection::maybeThrow('before_combined_start_verifier');
            $result = $this->verifier->verify($this->layout->frontendPath(), $expectedBuild);
            // F2: Prove the site is live (down file absent) while StartVerifier
            // runs — between artisan up and the terminal commit. No-op outside
            // testing; armed in the combined cutover happy-path test.
            FaultInjection::observe(
                'combined_verify_window_down_absent',
                fn () => ! is_file($this->layout->backendPath().'/storage/framework/down'),
            );

            return $result;
        } catch (\Throwable $failure) {
            // Persistence belongs to performFrontendVerifyWindow's outer catch,
            // after it has successfully re-entered maintenance.
            throw $failure instanceof ControlPlaneException
                ? $failure
                : new ControlPlaneException('Start verification failed: '.$failure->getMessage(), 0, $failure);
        }
    }

    private function performCombinedRollbackWindow(int $updateId, SchemaLifecycle $schema): void
    {
        $update = $this->loadRow($updateId);
        $operationId = $this->operationId($update);
        $state = $this->schemaState($update);
        $schema->enterMaintenance($operationId, $state->targetBatch);
        $this->rollbackCombined($updateId, $schema, true);
    }

    private function rollbackCombined(
        int $updateId,
        SchemaLifecycle $schema,
        bool $nodeStopped,
    ): void {
        $update = $this->loadRow($updateId);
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
            $rollbackUpdate = $this->loadRow($updateId);
            $rollbackManifest = $this->manifest($rollbackUpdate);
            $priorIdentity = $rollbackManifest['backend_prior_identity'] ?? null;
            $snapshotIdentity = $rollbackManifest['backend_snapshot_identity'] ?? null;
            if (! is_array($priorIdentity)) {
                $this->markRecoveryRow(
                    $rollbackUpdate,
                    $operationId,
                    'backend_prior_identity_missing',
                    'Exact pre-cutover backend identity is missing before rollback.',
                );

                throw new ControlPlaneException('Backend prior identity is required before rollback.');
            }
            if (is_array($snapshotIdentity) && ! $this->sameIdentity($priorIdentity, $snapshotIdentity)) {
                $this->markRecoveryRow(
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
                    $update = $this->lockRow($updateId);
                    $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_STOP])->save();
                });

                return;
            }

            $this->reconcileInsideTransaction($updateId);
            $update = $this->loadRow($updateId);
            if ((string) $update->status !== LifecycleStatus::AWAITING_ROLLBACK_START) {
                DB::transaction(function () use ($updateId): void {
                    $update = $this->lockRow($updateId);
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
                $update = $this->lockRow($updateId);
                $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_START])->save();
            });

            return;
        }

        $schema->leaveMaintenance($operationId, $state->targetBatch);
        DB::transaction(function () use ($updateId): void {
            $update = $this->lockRow($updateId);
            $update->forceFill([
                'status' => LifecycleStatus::FAILED,
                'finished_at' => now(),
            ])->save();
        });
    }

    private function handleCombinedFailure(
        int $updateId,
        SchemaLifecycle $schema,
        string $entryStatus,
        \Throwable $failure,
    ): void {
        $currentUpdate = $this->loadRow($updateId);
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
                $update = $this->lockRow($updateId);
                $this->markRecoveryRow(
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
                $update = $this->lockRow($updateId);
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
            $verifyOperationId = $this->operationId($this->loadRow($updateId));
            $verifyState = $this->schemaState($this->loadRow($updateId));
            $schema->enterMaintenance($verifyOperationId, $verifyState->targetBatch);

            $verifyOperationId = $this->persistRollbackWaitRow($updateId, $failure->getMessage());
            $this->appendRollbackWaitPhase($verifyOperationId, 'generic_verify_window_failed');

            return;
        }

        $schemaState = $this->manifest($this->loadRow($updateId))['schema_migration_state'] ?? null;
        if (! is_array($schemaState)) {
            // H1 defense-in-depth: cutoverWithNonce persists schema_migration_state
            // atomically with the claim, so reaching here without it means the
            // row is in an unrecoverable mid-cutover state (pre-H1 brick, a
            // future bug, or a manually corrupted manifest). Mark
            // CUTOVER_RECOVERY_REQUIRED rather than silently returning and
            // stranding the row with no operator path forward.
            DB::transaction(function () use ($updateId, $failure): void {
                $update = $this->lockRow($updateId);
                $operationId = $this->operationIdLoose($update) ?? 'unknown-'.$updateId;
                $this->markRecoveryRow(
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
        $rollbackOperationId = $this->operationId($this->loadRow($updateId));
        $rollbackState = $this->schemaState($this->loadRow($updateId));
        $schema->enterMaintenance($rollbackOperationId, $rollbackState->targetBatch);

        try {
            $this->rollbackCombined($updateId, $schema, $nodeStopped);
        } catch (SchemaRecoveryRequired $recoveryFailure) {
            $this->persistSchemaRecovery($updateId, $recoveryFailure);
            throw $recoveryFailure;
        } catch (ControlPlaneException $rollbackFailure) {
            DB::transaction(function () use ($updateId, $rollbackFailure): void {
                $update = $this->lockRow($updateId);
                $this->markRecoveryRow(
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
                $update = $this->lockRow($updateId);
                $operationId = $this->operationIdLoose($update) ?? 'unknown-'.$updateId;
                $this->markRecoveryRow(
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

    private function persistSchemaRecovery(int $updateId, SchemaRecoveryRequired $failure): void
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

    private function assertCombinedResumeIdentities(SystemUpdate $update, bool $requireFrontendStage = true): void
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
                $this->markRecoveryRow(
                    $update,
                    $operationId,
                    'combined_member_stage_binding_missing',
                    (string) $binding['member'].' stage binding is missing on combined resume',
                );

                throw new ControlPlaneException('Combined '.(string) $binding['member'].' stage binding is missing on resume.');
            }

            if ($binding['required'] && ! is_dir($path)) {
                $this->markRecoveryRow(
                    $update,
                    $operationId,
                    'combined_member_stage_missing',
                    (string) $binding['member'].' stage is missing on combined resume',
                    ['stage' => $path],
                );

                throw new ControlPlaneException('Combined '.(string) $binding['member'].' stage is missing on resume.');
            }

            if (is_dir($path) && ! $this->identities->matchesRecord($path, $identity)) {
                $this->markRecoveryRow(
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

    /** @param array<string, mixed> $backend */
    private function persistPreCutoverSchemaState(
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

    private function persistSchemaState(int $updateId, SchemaMigrationState $state, string $phase): void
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

    /**
     * @param  array<string, mixed>  $expected
     * @param  array<string, mixed>  $actual
     */
    private function sameIdentity(array $expected, array $actual): bool
    {
        foreach (['role', 'operation_id', 'build_id', 'digest'] as $field) {
            if (! hash_equals((string) ($expected[$field] ?? ''), (string) ($actual[$field] ?? ''))) {
                return false;
            }
        }

        return true;
    }

    private function schemaState(SystemUpdate $update): SchemaMigrationState
    {
        $state = $this->manifest($update)['schema_migration_state'] ?? null;
        if (! is_array($state)) {
            throw new ControlPlaneException('Durable schema migration state is missing.');
        }

        return SchemaMigrationState::fromArray($state);
    }

    private function writeCombinedReceipt(SystemUpdate $update, SchemaMigrationState $state): void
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

    /** @param array{legacy_read: bool, build_v1_read: bool, skipped: bool} $results */
    private function persistBackendProbeResults(int $updateId, array $results): void
    {
        DB::transaction(function () use ($updateId, $results): void {
            $update = $this->lockRow($updateId);
            $manifest = $this->manifest($update);
            $manifest['backend_probe_results'] = $results;
            $update->forceFill(['manifest' => $manifest])->save();
        });
    }

    /** @return array<string, mixed>|null */
    private function journalPayload(string $operationId, string $phase): ?array
    {
        $payload = null;
        foreach ($this->journal->entries($operationId) as $entry) {
            if (($entry['phase'] ?? null) === $phase && is_array($entry['payload'] ?? null)) {
                $payload = $entry['payload'];
            }
        }

        return $payload;
    }

    private function performActivation(
        int $updateId,
        string $awaitingStatus = LifecycleStatus::AWAITING_FRONTEND_START,
        string $awaitingPhase = JournalPhase::AWAITING_FRONTEND_START,
    ): void {
        $update = $this->lockRow($updateId);
        $this->assertV2Enabled();
        $operationId = $this->operationId($update);
        // Continue from either awaiting_frontend_stop (direct/test path) or
        // activating_frontend (nonce-claimed path, where the claim transaction
        // already transitioned the status atomically).
        $this->assertStatus($update, [
            LifecycleStatus::AWAITING_FRONTEND_STOP,
            LifecycleStatus::ACTIVATING_FRONTEND,
        ]);
        $manifest = $this->manifest($update);
        $this->assertExactTuple($operationId, $manifest, (string) ($manifest['artifact_path'] ?? ''), requireClaimedJournal: true);

        $stageDir = (string) ($manifest['stage_dir'] ?? '');
        $stagedBuildId = (string) ($manifest['staged_build_id'] ?? '');
        $live = $this->layout->frontendPath();
        $rollbackDir = $this->frontendRollbackDir($operationId);
        $expectedLiveBuild = (string) ($manifest['live_build_id_at_stage'] ?? '');
        if ($stageDir === '' || ! is_dir($stageDir)) {
            throw new ControlPlaneException('Staged frontend tree is missing; cannot activate.');
        }
        if ($expectedLiveBuild === '') {
            throw new ControlPlaneException('Activation requires a recorded live_build_id_at_stage.');
        }

        $this->startMutationWindow();
        $this->assertMayMutate();

        $currentLiveBuild = $this->validator->readBuildId($live);
        if (! hash_equals($expectedLiveBuild, $currentLiveBuild)) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'live_build_mismatch', 'expected' => $expectedLiveBuild, 'actual' => $currentLiveBuild]);
            throw new ControlPlaneException("Live BUILD_ID changed since staging (expected {$expectedLiveBuild}, found {$currentLiveBuild}); refusing activation.");
        }

        $priorLive = $this->requireIdentity($manifest, 'prior_live_identity', $update, $operationId);
        $this->assertLiveIdentityValid($live, $priorLive, $expectedLiveBuild);

        $probe = $this->liveness->probe($expectedLiveBuild);
        if ($probe['veto']) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'positive_liveness_veto']);
            throw new ControlPlaneException('Direct-origin probe still serves the expected live build; refusing activation without Node stop.');
        }
        if ($probe['reachable'] && $probe['build_id'] === null) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'reachable_null_build']);
            throw new ControlPlaneException('Direct-origin probe is reachable without a parseable build ID; refusing activation.');
        }
        if ($probe['reachable'] && $probe['build_id'] !== null && ! hash_equals($expectedLiveBuild, (string) $probe['build_id'])) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'ambiguous_reachable_build']);
            throw new ControlPlaneException('Direct-origin probe is reachable with an unexpected build ID; refusing activation.');
        }

        $validated = $this->validator->validate($stageDir, $live);
        if ($stagedBuildId === '' || ! hash_equals($stagedBuildId, $validated['build_id'])) {
            throw new ControlPlaneException('Staged build ID missing or changed since staging; refusing activation.');
        }

        $this->identities->assertRole($stageDir, DirectoryRole::Stage);
        $this->identities->assertOperation($stageDir, $operationId);
        $this->identities->assertBuild($stageDir, $validated['build_id']);
        $this->identities->assertIntact($stageDir);

        // Mandatory exact stage_identity — missing enters recovery.
        $stageIdentity = $this->requireIdentity($manifest, 'stage_identity', $update, $operationId);
        if (! $this->identities->matchesRecord($stageDir, $stageIdentity)) {
            throw new ControlPlaneException('Stage tree does not match recorded stage_identity; refusing activation.');
        }

        $update->forceFill(['status' => LifecycleStatus::ACTIVATING_FRONTEND])->save();
        if (! $this->journal->hasPhase($operationId, JournalPhase::ACTIVATING_FRONTEND)) {
            $this->journal->append($operationId, JournalPhase::ACTIVATING_FRONTEND, ['build_id' => $validated['build_id']]);
        }

        $this->pairedRename(
            $update,
            $operationId,
            $live,
            $rollbackDir,
            $stageDir,
            $validated['build_id'],
            activation: true,
            incomingIdentity: $this->requireIdentity($manifest, 'stage_identity', $update, $operationId),
            holdingIdentity: $this->requireIdentity($manifest, 'prior_live_identity', $update, $operationId),
        );

        $manifest = $this->manifest($update);
        $manifest['rollback_dir'] = $rollbackDir;
        $manifest['activated_build_id'] = $validated['build_id'];
        $manifest['activated_identity'] = $this->identities->identify($live);
        $this->finalizeAwaitingStart(
            $update,
            $operationId,
            $awaitingStatus,
            $awaitingPhase,
            $manifest,
            $validated['build_id'],
        );
    }

    private function performRollback(int $updateId): void
    {
        $update = $this->lockRow($updateId);
        $this->assertV2Enabled();
        $operationId = $this->operationId($update);
        // Continue from either awaiting_rollback_stop (direct/test path) or
        // rolling_back_frontend (nonce-claimed path).
        $this->assertStatus($update, [
            LifecycleStatus::AWAITING_ROLLBACK_STOP,
            LifecycleStatus::ROLLING_BACK_FRONTEND,
        ]);
        $manifest = $this->manifest($update);
        $this->assertExactTuple($operationId, $manifest, (string) ($manifest['artifact_path'] ?? ''), requireClaimedJournal: true);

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

        $this->startMutationWindow();
        $this->assertMayMutate();

        $currentLiveBuild = $this->validator->readBuildId($live);
        if (! hash_equals($expectedLiveBuild, $currentLiveBuild)) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'rollback_live_build_mismatch']);
            throw new ControlPlaneException("Live BUILD_ID for rollback is {$currentLiveBuild}; expected activated {$expectedLiveBuild}.");
        }

        // Live must carry the exact activated identity — mandatory, no skip.
        if (! is_array($activatedIdentity)) {
            $this->enterRecoveryForMissingIdentity($update, $operationId, 'activated_identity');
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
            $this->enterRecoveryForMissingIdentity($update, $operationId, 'prior_live_identity');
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

        $this->pairedRename(
            $update,
            $operationId,
            $live,
            $quarantineDir,
            $rollbackDir,
            $rollbackBuild,
            activation: false,
            incomingIdentity: $this->requireIdentity($manifest, 'prior_live_identity', $update, $operationId),
            holdingIdentity: $this->requireIdentity($manifest, 'activated_identity', $update, $operationId),
        );

        $this->finalizeAwaitingStart($update, $operationId, LifecycleStatus::AWAITING_ROLLBACK_START, JournalPhase::AWAITING_ROLLBACK_START, null, $rollbackBuild);
    }

    /**
     * @return array{build_id: string, homepage_ok: bool, asset_ok: bool, route_cache_ok: bool, served_build_verified: bool}
     */
    private function performVerify(int $updateId): array
    {
        $update = $this->lockRow($updateId);
        $this->assertNotRecovery($update);
        $status = (string) $update->status;
        if (! in_array($status, [LifecycleStatus::AWAITING_FRONTEND_START, LifecycleStatus::AWAITING_ROLLBACK_START], true)) {
            throw new ControlPlaneException("Cannot verify start in status {$status}.");
        }

        $isRollback = $status === LifecycleStatus::AWAITING_ROLLBACK_START;
        $operationId = $this->operationId($update);
        $manifest = $this->manifest($update);
        $expectedBuild = $isRollback
            ? (string) ($manifest['live_build_id_at_stage'] ?? '')
            : (string) ($manifest['activated_build_id'] ?? $manifest['staged_build_id'] ?? '');

        $update->forceFill(['status' => $isRollback ? LifecycleStatus::ROLLBACK_SMOKE_TESTING : LifecycleStatus::SMOKE_TESTING])->save();
        $this->journal->append($operationId, $isRollback ? JournalPhase::ROLLBACK_SMOKE_TESTING : JournalPhase::SMOKE_TESTING, []);

        try {
            $result = $this->verifier->verify($this->layout->frontendPath(), $expectedBuild);
        } catch (\Throwable $e) {
            $this->pendingVerifyFailure = [
                'operation_id' => $operationId,
                'is_rollback' => $isRollback,
                'message' => $e->getMessage(),
            ];

            throw $e instanceof ControlPlaneException
                ? $e
                : new ControlPlaneException('Start verification failed: '.$e->getMessage(), 0, $e);
        }

        $terminal = $isRollback ? LifecycleStatus::ROLLED_BACK : LifecycleStatus::COMPLETED;
        $phase = $isRollback ? JournalPhase::ROLLED_BACK : JournalPhase::COMPLETED;
        $manifest['verification'] = $result;

        FaultInjection::maybeThrow('before_final_row:'.$terminal);

        $update->forceFill([
            'status' => $terminal,
            'finished_at' => now(),
            'error' => null,
            'manifest' => $manifest,
        ])->save();

        FaultInjection::maybeThrow('after_final_row:'.$terminal);

        $update->appendLog('Start verification passed; update '.$terminal.'.', ['operation_id' => $operationId, 'result' => $result]);
        $this->journal->append($operationId, $phase, $result);

        return $result;
    }

    /** @var array{operation_id: string, is_rollback: bool, message: string}|null */
    private ?array $pendingVerifyFailure = null;

    private function flushPendingVerifyFailure(int $updateId): void
    {
        if ($this->pendingVerifyFailure === null) {
            return;
        }
        $pending = $this->pendingVerifyFailure;
        $this->pendingVerifyFailure = null;

        DB::transaction(function () use ($updateId, $pending): void {
            $update = $this->lockRow($updateId);
            $operationId = $pending['operation_id'];
            if ($pending['is_rollback']) {
                $this->markRecoveryRow($update, $operationId, 'rollback_verify_failed', $pending['message']);

                return;
            }
            $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_STOP, 'error' => $pending['message']])->save();
        });

        if (! $pending['is_rollback']) {
            $this->appendRollbackWaitPhase(
                $pending['operation_id'],
                'activation_verify_failed',
                ['error' => $pending['message']],
            );
        }
    }

    // --------------------------------------------------------- paired rename

    /**
     * Shared paired-rename primitive for activation and rollback.
     *
     * @param  array<string, mixed>|null  $incomingIdentity  Exact identity expected at incoming before finish.
     * @param  array<string, mixed>|null  $holdingIdentity  Exact identity expected at holding after first rename.
     */
    private function pairedRename(
        SystemUpdate $update,
        string $operationId,
        string $live,
        string $holdingDir,
        string $incomingDir,
        string $incomingBuildId,
        bool $activation,
        ?array $incomingIdentity = null,
        ?array $holdingIdentity = null,
    ): void {
        $this->assertMayMutate();

        $holdingParent = dirname($holdingDir);
        if (! is_dir($holdingParent) && ! @mkdir($holdingParent, 0755, true) && ! is_dir($holdingParent)) {
            throw new ControlPlaneException('Unable to create holding parent: '.$holdingParent);
        }

        $this->paths->assertSameFilesystem($live, $incomingDir, 'live frontend', 'incoming');
        $this->paths->assertSameFilesystem($live, $holdingParent, 'live frontend', 'holding parent');

        // Exact incoming identity before any rename (stage_identity / prior_live_identity).
        if (is_array($incomingIdentity) && ! $this->identities->matchesRecord($incomingDir, $incomingIdentity)) {
            throw new ControlPlaneException('Incoming tree identity does not match the recorded identity; refusing rename.');
        }

        $beforeFirst = $activation ? JournalPhase::BEFORE_LIVE_TO_ROLLBACK : JournalPhase::BEFORE_LIVE_TO_SNAPSHOT;
        $afterFirst = $activation ? JournalPhase::LIVE_MOVED_TO_ROLLBACK : JournalPhase::LIVE_MOVED_TO_SNAPSHOT;
        $beforeSecond = $activation ? JournalPhase::BEFORE_STAGE_TO_LIVE : JournalPhase::BEFORE_ROLLBACK_TO_LIVE;
        $afterSecond = $activation ? JournalPhase::STAGE_MOVED_TO_LIVE : JournalPhase::ROLLBACK_MOVED_TO_LIVE;
        $firstLabel = $activation ? 'activation_live_to_holding' : 'rollback_live_to_holding';
        $secondLabel = $activation ? 'activation_incoming_to_live' : 'rollback_incoming_to_live';

        $this->journal->append($operationId, $beforeFirst, ['live' => $live, 'holding' => $holdingDir]);

        if (! $this->atomicRename($live, $holdingDir, $firstLabel)) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'live_rename_failed']);
            throw new ControlPlaneException('Failed to rename live frontend to holding directory.');
        }

        $this->markFirstRenameSucceeded();
        // Holding must still carry the exact pre-rename live identity.
        if (is_array($holdingIdentity) && ! $this->identities->matchesRecord($holdingDir, $holdingIdentity)) {
            throw new ControlPlaneException('Holding tree identity does not match the recorded pre-rename identity after first rename.');
        }
        $this->journal->append($operationId, $afterFirst, ['holding' => $holdingDir]);
        $this->journal->append($operationId, $beforeSecond, ['incoming' => $incomingDir, 'live' => $live]);

        try {
            $this->assertMayPerformPostRename(PostRenameAction::Finish);

            // Re-validate exact incoming identity immediately before finish.
            if (is_array($incomingIdentity) && ! $this->identities->matchesRecord($incomingDir, $incomingIdentity)) {
                throw new ControlPlaneException('Incoming tree identity changed before finish rename; refusing.');
            }

            if (! $this->atomicRename($incomingDir, $live, $secondLabel)) {
                throw new ControlPlaneException('Failed to rename incoming tree to live.');
            }

            $this->journal->append($operationId, $afterSecond, ['live' => $live, 'build_id' => $incomingBuildId]);

            $actualBuild = $this->validator->readBuildId($live);
            if (! hash_equals($incomingBuildId, $actualBuild)) {
                throw new ControlPlaneException("Post-rename live BUILD_ID is {$actualBuild}; expected {$incomingBuildId}.");
            }
            // Exact post-rename live identity: must match the recorded incoming identity.
            if (is_array($incomingIdentity) && ! $this->identities->matchesRecord($live, $incomingIdentity)) {
                throw new ControlPlaneException('Post-rename live identity does not match the recorded incoming identity.');
            }
        } catch (\Throwable $e) {
            // If the second rename completed with the exact identity, this is a
            // post-success crash — record the durable MOVED phase and re-throw
            // WITHOUT compensation. A different intact same-BUILD_ID tree fails.
            $secondCompleted = is_dir($live)
                && ! is_dir($incomingDir)
                && $this->buildMatches($live, $incomingBuildId)
                && (is_array($incomingIdentity) ? $this->identities->matchesRecord($live, $incomingIdentity) : true);

            if (! $secondCompleted) {
                $this->compensate($operationId, $live, $holdingDir, $e, $update, $activation, $holdingIdentity);
            } elseif (! $this->journal->hasPhase($operationId, $afterSecond)) {
                $this->journal->append($operationId, $afterSecond, ['live' => $live, 'build_id' => $incomingBuildId, 'reconciled' => true]);
            }

            throw $e instanceof ControlPlaneException
                ? $e
                : new ControlPlaneException('Cutover second rename failed: '.$e->getMessage(), 0, $e);
        }
    }

    /**
     * Restore live from holding after a failed second rename.
     *
     * @param  array<string, mixed>|null  $holdingIdentity
     */
    private function compensate(
        string $operationId,
        string $live,
        string $holdingDir,
        \Throwable $cause,
        SystemUpdate $update,
        bool $activation,
        ?array $holdingIdentity = null,
    ): void {
        FaultInjection::maybeThrow('before_compensation');
        $this->journal->append($operationId, JournalPhase::COMPENSATION_STARTED, ['error' => $cause->getMessage()]);

        try {
            $this->assertMayPerformPostRename(PostRenameAction::Compensate);

            if (is_dir($live)) {
                throw new ControlPlaneException('Live path exists during compensation; recovery required.');
            }
            // Exact holding identity before restore.
            if (is_array($holdingIdentity) && ! $this->identities->matchesRecord($holdingDir, $holdingIdentity)) {
                throw new ControlPlaneException('Holding tree identity does not match the recorded identity before compensation.');
            }
            if (! $this->atomicRename($holdingDir, $live, 'compensation_holding_to_live')) {
                throw new ControlPlaneException('Compensation rename failed.');
            }

            // Exact restored live identity after compensation.
            if (is_array($holdingIdentity) && ! $this->identities->matchesRecord($live, $holdingIdentity)) {
                throw new ControlPlaneException('Restored live identity does not match the recorded holding identity after compensation.');
            }

            $this->journal->append($operationId, JournalPhase::COMPENSATION_SUCCEEDED, []);
            $awaiting = $activation ? LifecycleStatus::AWAITING_FRONTEND_STOP : LifecycleStatus::AWAITING_ROLLBACK_STOP;
            $phase = $activation ? JournalPhase::AWAITING_FRONTEND_STOP : JournalPhase::AWAITING_ROLLBACK_STOP;
            $update->forceFill(['status' => $awaiting, 'error' => 'compensated_after_failed_second_rename: '.$cause->getMessage()])->save();
            if (! $this->journal->hasPhase($operationId, $phase)) {
                $this->journal->append($operationId, $phase, ['reason' => 'compensated']);
            }
        } catch (\Throwable $compensationError) {
            $this->markRecoveryRow($update, $operationId, 'compensation_failed', $compensationError->getMessage(), ['cause' => $cause->getMessage(), 'live' => $live, 'holding' => $holdingDir]);

            return;
        }

        // Post-success crash window: compensation is committed. Reconcile will
        // observe COMPENSATION_SUCCEEDED and return the distinct awaiting state.
        FaultInjection::maybeThrow('after_compensation');
    }

    // ---------------------------------------------------------- convergence

    /**
     * Converge after a Phase B exception WHILE THE SAME MUTATION LOCKS REMAIN
     * HELD. Never swallows failure: either persists the authoritative row+journal
     * state or raises an explicit convergence failure after writing a durable
     * recovery marker. Never silently continues to lock release.
     */
    private function convergeWhileLocksHeld(int $updateId): void
    {
        try {
            FaultInjection::maybeThrow('before_reconcile_convergence');
            DB::transaction(fn () => $this->reconcileRow($this->lockRow($updateId)));
        } catch (\Throwable $e) {
            // Durable marker FIRST while locks remain held.
            $update = $this->loadRow($updateId);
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
                    $row = $this->lockRow($updateId);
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
    private function reconcileInsideTransaction(int $updateId): array
    {
        return DB::transaction(fn () => $this->reconcileRow($this->lockRow($updateId)));
    }

    /**
     * @return array{operation_id: string, status: string, action: string}
     */
    private function reconcileRow(SystemUpdate $update): array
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
                $this->markRecoveryRow($update, $operationId, 'compensated_live_identity_mismatch', 'restored live identity does not match recorded identity');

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
                $this->markRecoveryRow($update, $operationId, 'post_activation_identity_mismatch', 'live does not match activated identity');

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
            $this->finalizeAwaitingStart(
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
                $this->markRecoveryRow($update, $operationId, 'post_rollback_identity_mismatch', 'live does not match prior-live identity');

                return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
            }
            $this->finalizeAwaitingStart($update, $operationId, LifecycleStatus::AWAITING_ROLLBACK_START, JournalPhase::AWAITING_ROLLBACK_START, null, $expectedLiveBuild);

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
            $this->markRecoveryRow($update, $operationId, 'ambiguous_pre_first_rename', 'live present but identity mismatch');

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
        }

        if (! $liveExists && $holdingExists && $this->treeIsExactIdentity($holdingDir, $liveIdentity, $expectedOldBuild)) {
            $this->journal->append($operationId, $activation ? JournalPhase::LIVE_MOVED_TO_ROLLBACK : JournalPhase::LIVE_MOVED_TO_SNAPSHOT, ['reconciled' => true, 'holding' => $holdingDir]);

            return $this->reconcileHalfSwap($update, $operationId, $live, $incomingDir, $holdingDir, $activation, $liveIdentity, $expectedOldBuild, $expectedIncomingBuild, $finishedIdentity);
        }

        $this->markRecoveryRow($update, $operationId, 'ambiguous_pre_first_rename', 'cannot classify BEFORE_* window');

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

                if (! $this->atomicRename($incomingDir, $live, 'reconcile_finish_second')) {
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
                $this->finalizeAwaitingStart($update, $operationId, $status, $phase, $manifest, $expectedIncomingBuild);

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
                && $this->isFullIdentityRecord($holdingIdentity)
                && $this->identities->matchesRecord($holdingDir, $holdingIdentity);
            $hasExactLive = $this->isFullIdentityRecord($expectedLiveIdentity)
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
                $this->finalizeAwaitingStart($update, $operationId, $status, $phase, $manifest, $expectedIncomingBuild);

                return ['operation_id' => $operationId, 'status' => $status, 'action' => 'already_finished'];
            }
            $this->markRecoveryRow($update, $operationId, 'already_finished_identity_mismatch', 'live identity mismatch');

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
        }

        if (! $liveExists && $holdingExists && ! $incomingExists) {
            return $this->reconcileCompensate($update, $operationId, $live, $holdingDir, $activation, new ControlPlaneException('incoming missing during half-swap reconcile'), $holdingIdentity);
        }

        $this->markRecoveryRow($update, $operationId, 'ambiguous_half_swap', 'cannot determine finish vs compensate');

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
            if (! $this->atomicRename($holdingDir, $live, 'reconcile_compensate')) {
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
            $this->markRecoveryRow($update, $operationId, 'compensation_failed', $e->getMessage());

            return ['operation_id' => $operationId, 'status' => LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, 'action' => 'recovery_required'];
        }
    }

    // ----------------------------------------------------------- identities

    /**
     * Resolve the prior-live identity for a new operation. If the live tree has
     * a prior-release marker, capture it exactly. If absent, create + fsync a
     * fresh Live marker. A Stage marker at live is accepted only when a completed
     * deployment receipt proves it; Snapshot/Quarantine/unproven Stage fail.
     *
     * @return array<string, mixed>
     */
    private function resolvePriorLiveIdentity(string $operationId, string $liveBuild): array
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

    /**
     * Validate the live identity before activation. Live marker must be intact;
     * build must match disk. Live/prior-Stage-with-receipt valid; Snapshot/
     * Quarantine/unproven Stage rejected.
     *
     * @param  array<string, mixed>|null  $priorLive
     */
    private function assertLiveIdentityValid(string $live, ?array $priorLive, string $expectedBuild): void
    {
        $actual = $this->validator->readBuildId($live);
        if ($expectedBuild !== '' && ! hash_equals($expectedBuild, $actual)) {
            throw new ControlPlaneException("Live BUILD_ID is {$actual}; expected {$expectedBuild}.");
        }

        if ($priorLive === null || $priorLive === []) {
            return;
        }

        if (! $this->treeIsExactIdentity($live, $priorLive, $expectedBuild)) {
            throw new ControlPlaneException('Live tree identity does not match the recorded prior-live identity.');
        }
    }

    /**
     * @param  array<string, mixed>|null  $identity
     */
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

    // -------------------------------------------------------------- tuple

    /**
     * @return array<string, mixed>
     */
    private function computeTuple(SystemUpdate $update, string $artifactPath, string $checksum, string $operationId): array
    {
        $existing = $this->manifest($update);
        $kind = $existing['package_kind'] ?? null;
        $protocol = $existing['requires_updater_protocol'] ?? null;
        $version = $existing['version'] ?? $update->version;
        $manifestDigest = hash('sha256', json_encode([
            'package_kind' => $kind,
            'requires_updater_protocol' => $protocol,
            'version' => $version,
        ], JSON_THROW_ON_ERROR));
        $live = $this->layout->frontendPath();
        $liveBuild = $this->validator->readBuildId($live);

        return [
            'operation_id' => $operationId,
            'artifact_path' => $artifactPath,
            'artifact_checksum' => $checksum,
            'package_kind' => $kind,
            'requires_updater_protocol' => $protocol,
            'version' => $version,
            'manifest_digest' => $manifestDigest,
            'live_path' => $live,
            'live_build_id' => $liveBuild,
        ];
    }

    /**
     * Revalidate the exact pending/claimed tuple. Recomputes the canonical
     * manifest digest from current fields; does not trust a stored digest alone.
     * When requireClaimedJournal is true, a missing CLAIMED entry fails closed
     * (never silently disables validation).
     *
     * @param  array<string, mixed>  $manifest
     */
    private function assertExactTuple(string $operationId, array $manifest, string $callerArtifactPath, bool $requireClaimedJournal = false): void
    {
        // Prefer immutable snapshots — never trust only loose mutated fields.
        $claimedSnap = $manifest['claimed_snapshot'] ?? null;
        $pendingSnap = $manifest['pending_snapshot'] ?? null;
        if (is_array($claimedSnap)) {
            $this->assertClaimedSnapshotFields($manifest, $callerArtifactPath);
        } elseif (is_array($pendingSnap) && ! $requireClaimedJournal) {
            $this->assertPendingSnapshotFields($manifest, $callerArtifactPath);
        }

        $checksum = (string) ($manifest['artifact_checksum'] ?? '');
        $path = (string) ($manifest['artifact_path'] ?? '');
        $kind = $manifest['package_kind'] ?? null;
        $protocol = $manifest['requires_updater_protocol'] ?? null;
        $version = $manifest['version'] ?? null;
        $liveBuild = (string) ($manifest['live_build_id_at_stage'] ?? '');
        $livePath = (string) ($manifest['live_path'] ?? $this->layout->frontendPath());

        if ($checksum === '') {
            throw new ControlPlaneException('Claimed tuple has empty artifact checksum; refusing.');
        }
        if ($path === '') {
            throw new ControlPlaneException('Claimed tuple has empty artifact path; refusing.');
        }
        if ($callerArtifactPath !== '' && ! hash_equals($path, $callerArtifactPath)) {
            throw new ControlPlaneException('Artifact path does not match the claimed tuple; refusing.');
        }
        if ($kind === null || $kind === '') {
            throw new ControlPlaneException('Claimed tuple missing package_kind; refusing.');
        }
        if ($protocol === null || $protocol === '') {
            throw new ControlPlaneException('Claimed tuple missing requires_updater_protocol; refusing.');
        }
        if ($version === null || $version === '') {
            throw new ControlPlaneException('Claimed tuple missing version; refusing.');
        }
        if ($liveBuild === '') {
            throw new ControlPlaneException('Claimed tuple missing live_build_id_at_stage; refusing.');
        }

        // Recompute canonical digest from current fields — do not trust stored alone.
        $recomputed = hash('sha256', json_encode([
            'package_kind' => $kind,
            'requires_updater_protocol' => $protocol,
            'version' => $version,
        ], JSON_THROW_ON_ERROR));
        $stored = (string) ($manifest['manifest_digest'] ?? '');
        if ($stored === '' || ! hash_equals($recomputed, $stored)) {
            throw new ControlPlaneException('Manifest digest mismatch against recomputed canonical fields; refusing.');
        }

        $claimed = null;
        foreach ($this->journal->entries($operationId) as $entry) {
            if (($entry['phase'] ?? '') === JournalPhase::CLAIMED) {
                $claimed = is_array($entry['payload'] ?? null) ? $entry['payload'] : [];
                break;
            }
        }

        if ($claimed === null) {
            if ($requireClaimedJournal) {
                throw new ControlPlaneException('CLAIMED journal entry is missing; cannot disable validation. Complete claim first.');
            }

            return;
        }

        $checks = [
            'artifact_checksum' => $checksum,
            'artifact_path' => $path,
            'live_build_id' => $liveBuild,
            'manifest_digest' => $recomputed,
            'package_kind' => (string) $kind,
            'requires_updater_protocol' => is_scalar($protocol) ? (string) $protocol : '',
            'version' => (string) $version,
            'live_path' => $livePath,
            'operation_id' => $operationId,
        ];

        foreach ($checks as $field => $actual) {
            $expected = (string) ($claimed[$field] ?? '');
            if ($expected === '') {
                // CLAIMED journal must carry every exact field.
                throw new ControlPlaneException("CLAIMED journal missing field {$field}; refusing.");
            }
            if ($actual === '' || ! hash_equals($expected, $actual)) {
                throw new ControlPlaneException("Tuple field {$field} changed since CLAIMED; refusing.");
            }
        }

        // Exact prior-live identity is part of the CLAIMED tuple when present.
        if (isset($claimed['prior_live_identity']) && is_array($claimed['prior_live_identity'])) {
            $rowPrior = $manifest['prior_live_identity'] ?? null;
            if (! is_array($rowPrior)
                || ! hash_equals((string) ($claimed['prior_live_identity']['digest'] ?? ''), (string) ($rowPrior['digest'] ?? ''))
                || ! hash_equals((string) ($claimed['prior_live_identity']['build_id'] ?? ''), (string) ($rowPrior['build_id'] ?? ''))) {
                throw new ControlPlaneException('Prior-live identity digest/build changed since CLAIMED; refusing.');
            }
        }
    }

    /**
     * Deterministic finalization: row status + AWAITING journal together so
     * final-row faults cannot leave row/journal asymmetric.
     *
     * @param  array<string, mixed>|null  $manifest
     */
    private function finalizeAwaitingStart(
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

    /**
     * Private facade rename with fault hooks. No public helper performs a
     * filesystem rename in production.
     */
    private function atomicRename(string $from, string $to, string $label): bool
    {
        FaultInjection::maybeThrow('before_rename:'.$label);
        $ok = @rename($from, $to);
        if ($ok) {
            FaultInjection::recordRename();
            FaultInjection::maybeThrow('after_rename:'.$label);
        }

        return $ok;
    }

    // ----------------------------------------------------------- helpers

    /**
     * @param  array<string, mixed>  $context
     */
    private function markRecoveryRow(SystemUpdate $update, string $operationId, string $reason, string $detail, array $context = []): void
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

    private function loadRow(int $updateId): SystemUpdate
    {
        $row = SystemUpdate::query()->find($updateId);
        if ($row === null) {
            throw new ControlPlaneException("SystemUpdate row {$updateId} not found.");
        }

        return $row;
    }

    /**
     * Build a NonceAuthority with the configured layout injected (used to
     * derive rollback/quarantine path bindings).
     */
    private function nonceAuthority(): NonceAuthority
    {
        return (new NonceAuthority)->withLayout($this->layout);
    }

    private function lockRow(int $updateId): SystemUpdate
    {
        $row = SystemUpdate::query()->whereKey($updateId)->lockForUpdate()->first();
        if ($row === null) {
            throw new ControlPlaneException("SystemUpdate row {$updateId} not found.");
        }

        return $row;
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

    private function assertV2Enabled(): void
    {
        if (! (bool) config('updater.v2_enabled', false)) {
            throw new ControlPlaneException('Updater v2 is disabled.');
        }
        if (! $this->controlRoot->isConfigured()) {
            throw new ControlPlaneException('UPDATER_CONTROL_ROOT is not configured.');
        }
    }

    private function hasOperation(SystemUpdate $update): bool
    {
        return $this->operationIdLoose($update) !== null;
    }

    /** @param array<string, mixed> $manifest */
    private function isCombinedCutoverManifest(array $manifest): bool
    {
        $claim = is_array($manifest['nonce_claim'] ?? null) ? $manifest['nonce_claim'] : [];

        return ($manifest['package_kind'] ?? null) === 'combined'
            && ($claim['action'] ?? null) === NonceAuthority::ACTION_CUTOVER;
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

    private function frontendStageDir(string $operationId): string
    {
        return $this->layout->stageRootFor($operationId).'/frontend';
    }

    private function frontendRollbackDir(string $operationId): string
    {
        return $this->layout->snapshotRootFor($operationId).'/frontend';
    }

    private function buildMatches(string $treeDir, string $expected): bool
    {
        try {
            return hash_equals($expected, $this->validator->readBuildId($treeDir));
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function canReuseValidatedStage(string $operationId, string $stageDir, array $manifest, string $liveBuild): bool
    {
        if (! is_dir($stageDir)) {
            return false;
        }
        if (! $this->journal->hasPhase($operationId, JournalPhase::STAGE_VALIDATED)) {
            return false;
        }
        $expectedBuild = (string) ($manifest['staged_build_id'] ?? '');
        $expectedLive = (string) ($manifest['live_build_id_at_stage'] ?? '');
        $expectedStage = (string) ($manifest['stage_dir'] ?? '');
        if ($expectedBuild === '' || $expectedLive === '') {
            return false;
        }
        if ($expectedStage !== '' && ! hash_equals($expectedStage, $stageDir)) {
            return false;
        }
        if (! hash_equals($expectedLive, $liveBuild)) {
            return false;
        }

        try {
            // Full revalidation: role/op/build/intact + complete validator pass.
            $this->validator->validate($stageDir, $this->layout->frontendPath());
            $this->identities->assertRole($stageDir, DirectoryRole::Stage);
            $this->identities->assertOperation($stageDir, $operationId);
            $this->identities->assertBuild($stageDir, $expectedBuild);
            $this->identities->assertIntact($stageDir);

            return hash_equals($expectedBuild, $this->validator->readBuildId($stageDir));
        } catch (\Throwable) {
            return false;
        }
    }

    /** @param array<string, mixed> $manifest */
    private function stageCombinedBackend(
        string $operationId,
        string $artifactPath,
        array $manifest,
        SystemUpdate $update,
    ): string {
        $parent = dirname($this->layout->backendPath());
        $stageDir = $parent.'/'.BackendOperationPurpose::CombinedCutover->stagePrefix().$operationId;
        if (is_dir($stageDir)) {
            $backend = is_array($manifest['backend'] ?? null) ? $manifest['backend'] : [];
            $identity = $this->identities->identify($stageDir);
            $inventory = is_array($backend['inventory'] ?? null) ? $backend['inventory'] : [];
            $actualChecksum = (new InventoryDigest)->compute($stageDir, $inventory);
            if (is_array($identity)
                && $this->identities->matchesRecord($stageDir, $identity)
                && hash_equals($operationId, (string) ($identity['operation_id'] ?? ''))
                && hash_equals((string) ($backend['commit'] ?? ''), (string) ($identity['build_id'] ?? ''))
                && hash_equals((string) ($backend['checksum'] ?? ''), $actualChecksum)) {
                return $stageDir;
            }

            throw new ControlPlaneException('Existing backend stage does not match the claimed operation identity/checksum.');
        }

        $extractRoot = $parent.'/backend-cutover-extract-'.bin2hex(random_bytes(4));
        if (! @mkdir($extractRoot, 0700, true) && ! is_dir($extractRoot)) {
            throw new ControlPlaneException('Unable to create backend extraction root.');
        }

        try {
            $process = new Process(
                ['tar', '-xzf', $artifactPath, '-C', $extractRoot, 'backend'],
                null,
                null,
                null,
                (int) config('updater.process_timeout', 600),
            );
            $process->run();
            $update->appendLog('backend stage extract', ['code' => $process->getExitCode()]);
            if (! $process->isSuccessful() || ! is_dir($extractRoot.'/backend')) {
                throw new ControlPlaneException('Failed to extract backend member from combined artifact.');
            }

            return BootstrapService::fromConfig()->stage(
                $operationId,
                $extractRoot.'/backend',
                $manifest,
                BackendOperationPurpose::CombinedCutover,
            );
        } finally {
            if (is_dir($extractRoot)) {
                $this->deleteTree($extractRoot);
            }
        }
    }

    private function extractFrontend(string $artifactPath, string $stageDir, SystemUpdate $update): void
    {
        $parent = dirname($stageDir);
        if (! is_dir($parent) && ! @mkdir($parent, 0755, true) && ! is_dir($parent)) {
            throw new ControlPlaneException('Unable to create stage parent: '.$parent);
        }

        $extractRoot = $parent.'/extract-'.bin2hex(random_bytes(4));
        if (! @mkdir($extractRoot, 0755, true) && ! is_dir($extractRoot)) {
            throw new ControlPlaneException('Unable to create extract root: '.$extractRoot);
        }

        try {
            $cmd = ['tar', '-xzf', $artifactPath, '-C', $extractRoot, 'frontend'];
            $process = new Process($cmd, null, null, null, (int) config('updater.process_timeout', 600));
            $process->run();
            $update->appendLog('stage extract: '.implode(' ', $cmd), ['out' => $process->getOutput(), 'err' => $process->getErrorOutput(), 'code' => $process->getExitCode()]);

            if (! $process->isSuccessful()) {
                $process = new Process(['tar', '-xzf', $artifactPath, '-C', $extractRoot], null, null, null, (int) config('updater.process_timeout', 600));
                $process->run();
                if (! $process->isSuccessful()) {
                    throw new ControlPlaneException('Failed to extract frontend from artifact.');
                }
            }

            $source = $extractRoot.'/frontend';
            if (! is_dir($source)) {
                if (is_file($extractRoot.'/package.json') || is_file($extractRoot.'/server.js')) {
                    $source = $extractRoot;
                } else {
                    throw new ControlPlaneException('Artifact does not contain a frontend/ tree.');
                }
            }

            if (! $this->atomicRename($source, $stageDir, 'stage_extract_to_stage')) {
                throw new ControlPlaneException('Unable to move extracted frontend into stage dir.');
            }
        } finally {
            if (is_dir($extractRoot)) {
                $this->deleteTree($extractRoot);
            }
        }
    }

    private function deleteTree(string $dir): void
    {
        if (! is_dir($dir)) {
            return;
        }
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST,
        );
        foreach ($iterator as $file) {
            $path = $file->getPathname();
            if ($file->isDir() && ! is_link($path)) {
                @rmdir($path);
            } else {
                @unlink($path);
            }
        }
        @rmdir($dir);
    }

    /**
     * @param  array<string, mixed>  $manifest
     * @return array<string, mixed>
     */
    private function requireIdentity(array $manifest, string $key, SystemUpdate $update, string $operationId): array
    {
        $identity = $manifest[$key] ?? null;
        if (! is_array($identity) || $identity === []) {
            $this->enterRecoveryForMissingIdentity($update, $operationId, $key);
            throw new ControlPlaneException("{$key} is mandatory; entered recovery.");
        }
        $this->assertFullIdentityRecord($identity, $key);

        return $identity;
    }

    private function isFullIdentityRecord(mixed $identity): bool
    {
        if (! is_array($identity)) {
            return false;
        }

        foreach (['role', 'operation_id', 'build_id', 'digest', 'path'] as $field) {
            if (! is_string($identity[$field] ?? null) || $identity[$field] === '') {
                return false;
            }
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $identity
     */
    private function assertFullIdentityRecord(array $identity, string $label): void
    {
        foreach (['role', 'operation_id', 'build_id', 'digest', 'path'] as $field) {
            $value = $identity[$field] ?? '';
            if (! is_string($value) && ! is_int($value)) {
                throw new ControlPlaneException("{$label} missing required field {$field}.");
            }
            if ((string) $value === '') {
                throw new ControlPlaneException("{$label} missing required field {$field}.");
            }
        }
    }

    private function enterRecoveryForMissingIdentity(SystemUpdate $update, string $operationId, string $key): void
    {
        $this->markRecoveryRow($update, $operationId, 'missing_identity', $key.' is mandatory at this lifecycle point');
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertMatchesPendingSnapshot(array $manifest, string $callerArtifactPath, SystemUpdate $update): void
    {
        $pending = $manifest['pending_snapshot'] ?? null;
        if (! is_array($pending)) {
            throw new ControlPlaneException('Immutable pending_snapshot is missing; refusing resume.');
        }
        $checksum = (string) ($update->checksum ?? '');
        $path = (string) ($update->artifact_path ?? '');
        if ($checksum === '' || ! hash_equals((string) $pending['artifact_checksum'], $checksum)) {
            throw new ControlPlaneException('Row checksum does not match immutable pending_snapshot.');
        }
        if ($path === '' || ! hash_equals((string) $pending['artifact_path'], $path)) {
            throw new ControlPlaneException('Row artifact_path does not match immutable pending_snapshot.');
        }
        if ($callerArtifactPath !== '' && ! hash_equals((string) $pending['artifact_path'], $callerArtifactPath)) {
            throw new ControlPlaneException('Caller artifact path does not match immutable pending_snapshot.');
        }
        foreach (['package_kind', 'requires_updater_protocol', 'version', 'live_path', 'live_build_id', 'operation_id'] as $field) {
            $expected = $pending[$field] ?? null;
            $actual = match ($field) {
                'live_build_id' => $manifest['live_build_id_at_stage'] ?? null,
                default => $manifest[$field] ?? null,
            };
            if ($expected === null || $expected === '') {
                throw new ControlPlaneException("pending_snapshot missing {$field}.");
            }
            if ((string) $actual !== (string) $expected && ! (is_scalar($actual) && is_scalar($expected) && hash_equals((string) $expected, (string) $actual))) {
                throw new ControlPlaneException("Manifest field {$field} does not match immutable pending_snapshot.");
            }
        }
        $recomputed = $this->canonicalPendingDigest($pending);
        if (! hash_equals((string) ($pending['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('pending_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertMatchesClaimedSnapshot(array $manifest, string $callerArtifactPath, SystemUpdate $update): void
    {
        $claimed = $manifest['claimed_snapshot'] ?? null;
        if (! is_array($claimed)) {
            throw new ControlPlaneException('Immutable claimed_snapshot is missing; refusing.');
        }
        $this->assertFullIdentityRecord($claimed['prior_live_identity'] ?? [], 'claimed_snapshot.prior_live_identity');
        if ($callerArtifactPath !== '' && ! hash_equals((string) $claimed['artifact_path'], $callerArtifactPath)) {
            throw new ControlPlaneException('Caller artifact path does not match claimed_snapshot.');
        }
        $checksum = (string) ($update->checksum ?? '');
        if ($checksum === '' || ! hash_equals((string) $claimed['artifact_checksum'], $checksum)) {
            throw new ControlPlaneException('Row checksum does not match claimed_snapshot.');
        }
        $recomputed = $this->canonicalClaimedDigest($claimed);
        if (! hash_equals((string) ($claimed['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('claimed_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }

    /**
     * @param  array<string, mixed>  $pending
     */
    private function canonicalPendingDigest(array $pending): string
    {
        return hash('sha256', json_encode([
            'operation_id' => (string) ($pending['operation_id'] ?? ''),
            'artifact_path' => (string) ($pending['artifact_path'] ?? ''),
            'artifact_checksum' => (string) ($pending['artifact_checksum'] ?? ''),
            'package_kind' => $pending['package_kind'] ?? null,
            'requires_updater_protocol' => $pending['requires_updater_protocol'] ?? null,
            'version' => $pending['version'] ?? null,
            'live_path' => (string) ($pending['live_path'] ?? ''),
            'live_build_id' => (string) ($pending['live_build_id'] ?? ''),
        ], JSON_THROW_ON_ERROR));
    }

    /**
     * @param  array<string, mixed>  $claimed
     */
    private function canonicalClaimedDigest(array $claimed): string
    {
        $prior = is_array($claimed['prior_live_identity'] ?? null) ? $claimed['prior_live_identity'] : [];

        return hash('sha256', json_encode([
            'operation_id' => (string) ($claimed['operation_id'] ?? ''),
            'artifact_path' => (string) ($claimed['artifact_path'] ?? ''),
            'artifact_checksum' => (string) ($claimed['artifact_checksum'] ?? ''),
            'package_kind' => $claimed['package_kind'] ?? null,
            'requires_updater_protocol' => $claimed['requires_updater_protocol'] ?? null,
            'version' => $claimed['version'] ?? null,
            'live_path' => (string) ($claimed['live_path'] ?? ''),
            'live_build_id' => (string) ($claimed['live_build_id'] ?? ''),
            'prior_live_identity' => [
                'role' => (string) ($prior['role'] ?? ''),
                'operation_id' => (string) ($prior['operation_id'] ?? ''),
                'build_id' => (string) ($prior['build_id'] ?? ''),
                'digest' => (string) ($prior['digest'] ?? ''),
                'path' => (string) ($prior['path'] ?? ''),
            ],
        ], JSON_THROW_ON_ERROR));
    }

    private function canonicalManifestDigest(mixed $kind, mixed $protocol, mixed $version): string
    {
        return hash('sha256', json_encode([
            'package_kind' => $kind,
            'requires_updater_protocol' => $protocol,
            'version' => $version,
        ], JSON_THROW_ON_ERROR));
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertClaimedSnapshotFields(array $manifest, string $callerArtifactPath): void
    {
        $claimed = $manifest['claimed_snapshot'] ?? null;
        if (! is_array($claimed)) {
            throw new ControlPlaneException('Immutable claimed_snapshot is missing; refusing.');
        }
        $this->assertFullIdentityRecord($claimed['prior_live_identity'] ?? [], 'claimed_snapshot.prior_live_identity');
        if ($callerArtifactPath !== '' && ! hash_equals((string) $claimed['artifact_path'], $callerArtifactPath)) {
            throw new ControlPlaneException('Caller artifact path does not match claimed_snapshot.');
        }
        foreach (['artifact_path', 'artifact_checksum', 'package_kind', 'requires_updater_protocol', 'version', 'live_path', 'live_build_id', 'operation_id'] as $field) {
            $cval = $claimed[$field] ?? '';
            if ((is_string($cval) || is_int($cval)) === false || (string) $cval === '') {
                throw new ControlPlaneException("claimed_snapshot missing {$field}.");
            }
            $manifestField = match ($field) {
                'live_build_id' => 'live_build_id_at_stage',
                default => $field,
            };
            $actual = $manifest[$manifestField] ?? null;
            if ($actual !== null && $actual !== '' && ! hash_equals((string) $claimed[$field], (string) $actual)) {
                throw new ControlPlaneException("Manifest {$manifestField} does not match claimed_snapshot.");
            }
        }
        $recomputed = $this->canonicalClaimedDigest($claimed);
        if (! hash_equals((string) ($claimed['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('claimed_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertPendingSnapshotFields(array $manifest, string $callerArtifactPath): void
    {
        $pending = $manifest['pending_snapshot'] ?? null;
        if (! is_array($pending)) {
            throw new ControlPlaneException('Immutable pending_snapshot is missing; refusing.');
        }
        if ($callerArtifactPath !== '' && ! hash_equals((string) $pending['artifact_path'], $callerArtifactPath)) {
            throw new ControlPlaneException('Caller artifact path does not match pending_snapshot.');
        }
        foreach (['artifact_path', 'artifact_checksum', 'package_kind', 'requires_updater_protocol', 'version', 'live_path', 'live_build_id', 'operation_id'] as $field) {
            $pval = $pending[$field] ?? '';
            if ((is_string($pval) || is_int($pval)) === false || (string) $pval === '') {
                throw new ControlPlaneException("pending_snapshot missing {$field}.");
            }
        }
        $recomputed = $this->canonicalPendingDigest($pending);
        if (! hash_equals((string) ($pending['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('pending_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }
}
