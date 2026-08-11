<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\BackendOperationPurpose;
use App\Services\Updater\V2\BackendProbe;
use App\Services\Updater\V2\BootstrapService;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\DirectoryRole;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\LivenessProbe;
use App\Services\Updater\V2\SchemaLifecycle;
use App\Services\Updater\V2\SchemaMigrationState;
use Illuminate\Support\Facades\DB;

/**
 * Phase B-mutate: the backend window, backend cutover, frontend swap window,
 * and the non-combined activation path.
 *
 * No lock acquisition, no mutation-window state. The coordinator injects the
 * window gates (startMutationWindow / assertMayMutate) and the Reconcile /
 * resume capabilities it still owns (assertCombinedResumeIdentities,
 * reconcileInsideTransaction, convergeWhileLocksHeld) as closures.
 */
final class ActivatePhase
{
    /** @var \Closure(SystemUpdate, bool): void */
    private readonly \Closure $assertCombinedResumeIdentities;

    /** @var \Closure(int): array<string, mixed> */
    private readonly \Closure $reconcileInsideTransaction;

    /** @var \Closure(int): void */
    private readonly \Closure $convergeWhileLocksHeld;

    /** @var \Closure(): void */
    private readonly \Closure $startMutationWindow;

    /** @var \Closure(): void */
    private readonly \Closure $assertMayMutate;

    public function __construct(
        private readonly ControlRoot $controlRoot,
        private readonly LayoutMap $layout,
        private readonly Journal $journal,
        private readonly DirectoryIdentity $identities,
        private readonly FrontendStageValidator $validator,
        private readonly LivenessProbe $liveness,
        private readonly OperationPersistence $persistence,
        private readonly StagePhase $stagePhase,
        private readonly RenameBoundary $renameBoundary,
        \Closure $assertCombinedResumeIdentities,
        \Closure $reconcileInsideTransaction,
        \Closure $convergeWhileLocksHeld,
        \Closure $startMutationWindow,
        \Closure $assertMayMutate,
    ) {
        $this->assertCombinedResumeIdentities = $assertCombinedResumeIdentities;
        $this->reconcileInsideTransaction = $reconcileInsideTransaction;
        $this->convergeWhileLocksHeld = $convergeWhileLocksHeld;
        $this->startMutationWindow = $startMutationWindow;
        $this->assertMayMutate = $assertMayMutate;
    }

    public function backendWindow(int $updateId, SchemaLifecycle $schema): void
    {
        $update = $this->persistence->loadRow($updateId);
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
        ($this->assertCombinedResumeIdentities)($update, true);

        $this->backendCutover($updateId, $schema, $state);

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
            $this->persistence->persistBackendProbeResults($updateId, $probeResults);
        }

        $update = $this->persistence->loadRow($updateId);
        $this->persistence->writeCombinedReceipt($update, $this->schemaState($update));

        // Start the second maintenance window while Node is still up, then release
        // locks and wait for the operator to stop Node.
        $schema->enterMaintenance($operationId, $state->targetBatch);
        DB::transaction(function () use ($updateId): void {
            $update = $this->persistence->lockRow($updateId);
            $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
            $this->journal->append(
                $this->operationId($update),
                JournalPhase::AWAITING_FRONTEND_STOP,
                ['reason' => 'backend_window_complete'],
            );
        });
    }

    public function backendCutover(int $updateId, SchemaLifecycle $schema, SchemaMigrationState $state): void
    {
        $update = $this->persistence->loadRow($updateId);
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
                $this->persistence->markRecoveryRow(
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
            $this->persistence->persistSchemaState($updateId, $state, JournalPhase::BACKEND_MIGRATED);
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
                if (is_array($snapshotIdentity) && ! IdentityAssertions::sameIdentity($backendPriorIdentity, $snapshotIdentity)) {
                    $this->persistence->markRecoveryRow(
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
                    $this->persistence->markRecoveryRow(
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
                        || ! IdentityAssertions::sameIdentity($backendPriorIdentity, $snapshotIdentity)) {
                        $this->persistence->markRecoveryRow(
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
                $update = $this->persistence->loadRow($updateId);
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
                ($this->startMutationWindow)();
                ($this->assertMayMutate)();
                $bootstrap = BootstrapService::fromConfig();
                $snapshotDir = dirname($this->layout->backendPath()).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
                $snapshotIdentity = $manifest['backend_snapshot_identity'] ?? null;
                if (is_dir($snapshotDir) && ! is_array($snapshotIdentity)) {
                    if (! $this->identities->matchesRecord($snapshotDir, $backendPriorIdentity)) {
                        $this->persistence->markRecoveryRow(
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
                $update = $this->persistence->loadRow($updateId);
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
            $manifest = $this->manifest($this->persistence->loadRow($updateId));
            $bootstrap->postSwapValidation($operationId, $manifest);
        }
        if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_CACHES_REGENERATED)) {
            $bootstrap->regenerateCaches($operationId);
        }
        if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MIGRATED)) {
            if ($state->migrates) {
                $state = $schema->migrate($operationId, $state, leaveMaintenance: false);
            }
            $this->persistence->persistSchemaState($updateId, $state, JournalPhase::BACKEND_MIGRATED);
        }
    }

    public function frontendSwapWindow(int $updateId, SchemaLifecycle $schema): void
    {
        $update = $this->persistence->loadRow($updateId);
        $operationId = $this->operationId($update);
        $state = $this->schemaState($update);

        // The up-gap crash may have left Laravel up. Re-enter maintenance on every
        // resume before validating identities or renaming either frontend tree.
        $schema->enterMaintenance($operationId, $state->targetBatch);
        // Fixup 07#4: At the frontend window, a missing frontend stage can be a
        // valid second-rename crash state. Keep exact identity validation when
        // the stage exists, but let journal+filesystem reconciliation classify
        // the missing-stage topology instead of rejecting it preemptively.
        ($this->assertCombinedResumeIdentities)($update, false);

        $frontendStage = (string) ($this->manifest($update)['stage_dir'] ?? '');
        if ($frontendStage === '' || ! is_dir($frontendStage)) {
            $reconciled = ($this->reconcileInsideTransaction)($updateId);
            if ($reconciled['status'] === LifecycleStatus::AWAITING_NODE_RESTART) {
                return;
            }
            if ($reconciled['status'] === LifecycleStatus::CUTOVER_RECOVERY_REQUIRED) {
                throw new ControlPlaneException('Frontend second-rename crash topology could not be reconciled; recovery required.');
            }
        }

        try {
            DB::transaction(function () use ($updateId): void {
                $update = $this->persistence->lockRow($updateId);
                $update->forceFill(['status' => LifecycleStatus::ACTIVATING_FRONTEND])->save();
                $this->performActivation(
                    $updateId,
                    LifecycleStatus::AWAITING_NODE_RESTART,
                    JournalPhase::AWAITING_NODE_RESTART,
                );
            });
        } catch (\Throwable $failure) {
            ($this->convergeWhileLocksHeld)($updateId);
            throw $failure;
        }
    }

    public function performActivation(
        int $updateId,
        string $awaitingStatus = LifecycleStatus::AWAITING_FRONTEND_START,
        string $awaitingPhase = JournalPhase::AWAITING_FRONTEND_START,
    ): void {
        $update = $this->persistence->lockRow($updateId);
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
        $this->stagePhase->assertExactTuple($operationId, $manifest, (string) ($manifest['artifact_path'] ?? ''), requireClaimedJournal: true);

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

        ($this->startMutationWindow)();
        ($this->assertMayMutate)();

        $currentLiveBuild = $this->validator->readBuildId($live);
        if (! hash_equals($expectedLiveBuild, $currentLiveBuild)) {
            $this->journal->append($operationId, JournalPhase::ABORTED_PRE_SWAP, ['reason' => 'live_build_mismatch', 'expected' => $expectedLiveBuild, 'actual' => $currentLiveBuild]);
            throw new ControlPlaneException("Live BUILD_ID changed since staging (expected {$expectedLiveBuild}, found {$currentLiveBuild}); refusing activation.");
        }

        $priorLive = $this->persistence->requireIdentity($manifest, 'prior_live_identity', $update, $operationId);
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
        $stageIdentity = $this->persistence->requireIdentity($manifest, 'stage_identity', $update, $operationId);
        if (! $this->identities->matchesRecord($stageDir, $stageIdentity)) {
            throw new ControlPlaneException('Stage tree does not match recorded stage_identity; refusing activation.');
        }

        $update->forceFill(['status' => LifecycleStatus::ACTIVATING_FRONTEND])->save();
        if (! $this->journal->hasPhase($operationId, JournalPhase::ACTIVATING_FRONTEND)) {
            $this->journal->append($operationId, JournalPhase::ACTIVATING_FRONTEND, ['build_id' => $validated['build_id']]);
        }

        $this->renameBoundary->pairedRename(
            $update,
            $operationId,
            $live,
            $rollbackDir,
            $stageDir,
            $validated['build_id'],
            activation: true,
            incomingIdentity: $this->persistence->requireIdentity($manifest, 'stage_identity', $update, $operationId),
            holdingIdentity: $this->persistence->requireIdentity($manifest, 'prior_live_identity', $update, $operationId),
        );

        $manifest = $this->manifest($update);
        $manifest['rollback_dir'] = $rollbackDir;
        $manifest['activated_build_id'] = $validated['build_id'];
        $manifest['activated_identity'] = $this->identities->identify($live);
        $this->persistence->finalizeAwaitingStart(
            $update,
            $operationId,
            $awaitingStatus,
            $awaitingPhase,
            $manifest,
            $validated['build_id'],
        );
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
                || ! IdentityAssertions::sameIdentity($backendIdentity, $activatedIdentity)) {
                throw new ControlPlaneException('Live backend identity is missing or drifted on resume.');
            }
            $snapshotDir = dirname($this->layout->backendPath()).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
            $snapshotIdentity = $this->identities->identify($snapshotDir);
            if (! is_array($snapshotIdentity)
                || ! IdentityAssertions::sameIdentity($backendPriorIdentity, $snapshotIdentity)) {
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

    /**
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

    /** @param array<string, mixed>|null $identity */
    private function treeIsExactIdentity(string $treeDir, ?array $identity, string $expectedBuild): bool
    {
        if ($identity === null || $identity === []) {
            return false;
        }

        return $this->identities->matchesRecord($treeDir, $identity)
            && ($expectedBuild === '' || $this->buildMatches($treeDir, $expectedBuild));
    }

    private function buildMatches(string $treeDir, string $expected): bool
    {
        try {
            return hash_equals($expected, $this->validator->readBuildId($treeDir));
        } catch (\Throwable) {
            return false;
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

    private function operationId(SystemUpdate $update): string
    {
        $manifest = $this->manifest($update);
        $id = $manifest['operation_id'] ?? null;
        if (! is_string($id) || $id === '') {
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
