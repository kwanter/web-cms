<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\PathValidator;
use App\Services\Updater\V2\PostRenameAction;

/**
 * The irreducible paired-rename core: live→holding→live with exact identity
 * checks at every boundary, plus compensation when the second rename fails.
 *
 * This is the ONLY phase that may flip the firstRenameSucceeded flag, and the
 * only place that calls the coordinator's mutation-window gates. Those gates
 * are injected as closures (ponytail: single legitimate writer — the flag is
 * coordinator state, and RenameBoundary must still never acquire/release
 * locks; the closures are the narrow surface that keeps it that way).
 *
 * atomicRename is public because StagePhase's extractFrontend also uses it via
 * the same closure-injection pattern.
 */
final class RenameBoundary
{
    /** @var \Closure(): void */
    private readonly \Closure $assertMayMutate;

    /** @var \Closure(): void */
    private readonly \Closure $markFirstRenameSucceeded;

    /** @var \Closure(PostRenameAction): void */
    private readonly \Closure $assertMayPerformPostRename;

    public function __construct(
        private readonly Journal $journal,
        private readonly DirectoryIdentity $identities,
        private readonly PathValidator $paths,
        private readonly FrontendStageValidator $validator,
        private readonly OperationPersistence $persistence,
        \Closure $assertMayMutate,
        \Closure $markFirstRenameSucceeded,
        \Closure $assertMayPerformPostRename,
    ) {
        $this->assertMayMutate = $assertMayMutate;
        $this->markFirstRenameSucceeded = $markFirstRenameSucceeded;
        $this->assertMayPerformPostRename = $assertMayPerformPostRename;
    }

    /**
     * Shared paired-rename primitive for activation and rollback.
     *
     * @param  array<string, mixed>|null  $incomingIdentity  Exact identity expected at incoming before finish.
     * @param  array<string, mixed>|null  $holdingIdentity  Exact identity expected at holding after first rename.
     */
    public function pairedRename(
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
        ($this->assertMayMutate)();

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

        ($this->markFirstRenameSucceeded)();
        // Holding must still carry the exact pre-rename live identity.
        if (is_array($holdingIdentity) && ! $this->identities->matchesRecord($holdingDir, $holdingIdentity)) {
            throw new ControlPlaneException('Holding tree identity does not match the recorded pre-rename identity after first rename.');
        }
        $this->journal->append($operationId, $afterFirst, ['holding' => $holdingDir]);
        $this->journal->append($operationId, $beforeSecond, ['incoming' => $incomingDir, 'live' => $live]);

        try {
            ($this->assertMayPerformPostRename)(PostRenameAction::Finish);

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
    public function compensate(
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
            ($this->assertMayPerformPostRename)(PostRenameAction::Compensate);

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
            $this->persistence->markRecoveryRow($update, $operationId, 'compensation_failed', $compensationError->getMessage(), ['cause' => $cause->getMessage(), 'live' => $live, 'holding' => $holdingDir]);

            return;
        }

        // Post-success crash window: compensation is committed. Reconcile will
        // observe COMPENSATION_SUCCEEDED and return the distinct awaiting state.
        FaultInjection::maybeThrow('after_compensation');
    }

    /**
     * Private facade rename with fault hooks. No public helper performs a
     * filesystem rename in production.
     */
    public function atomicRename(string $from, string $to, string $label): bool
    {
        FaultInjection::maybeThrow('before_rename:'.$label);
        $ok = @rename($from, $to);
        if ($ok) {
            FaultInjection::recordRename();
            FaultInjection::maybeThrow('after_rename:'.$label);
        }

        return $ok;
    }

    private function buildMatches(string $treeDir, string $expected): bool
    {
        try {
            return hash_equals($expected, $this->validator->readBuildId($treeDir));
        } catch (\Throwable) {
            return false;
        }
    }
}
