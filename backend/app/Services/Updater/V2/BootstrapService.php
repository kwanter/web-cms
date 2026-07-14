<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use App\Models\SystemUpdate;
use Symfony\Component\Process\Process;

/**
 * Backend bootstrap orchestration service.
 *
 * Provides the preflight, staging, swap, post-swap validation, and rollback
 * logic that the self-contained bootstrap-v1.php runner delegates to when
 * running inside a Laravel context (tests, future Filament actions). The runner
 * itself reimplements the critical-path subset in plain PHP for the initial
 * install where Laravel is not yet available.
 *
 * This class is intentionally stateless: all durable state lives in the
 * external control root (journal, tokens, identities, recovery markers).
 */
final class BootstrapService
{
    public function __construct(
        private readonly ControlRoot $controlRoot,
        private readonly LayoutMap $layout,
        private readonly Journal $journal,
        TokenClaim $tokenClaim,
        private readonly DirectoryIdentity $identity,
        private readonly RecoveryMarker $recovery,
        private readonly AtomicFile $files,
        private readonly BootstrapManifest $manifest,
        private readonly PathValidator $paths,
    ) {
        // TokenClaim is held for symmetry with future Filament wiring and so
        // tests can introspect the bound collaborator; the runner itself
        // operates against the control root directly via $this->files.
        unset($tokenClaim);
    }

    public static function fromConfig(): self
    {
        $paths = new PathValidator;
        $files = new AtomicFile;
        $controlRoot = ControlRoot::fromConfig($paths);
        $layout = LayoutMap::fromConfig($paths);

        return new self(
            $controlRoot,
            $layout,
            new Journal($controlRoot, $files),
            new TokenClaim($controlRoot, $files),
            new DirectoryIdentity($files),
            new RecoveryMarker($controlRoot, $files),
            $files,
            new BootstrapManifest,
            $paths,
        );
    }

    /**
     * Run all preflight checks before any mutation.
     *
     * @param  array<string, mixed>  $manifest  Validated bootstrap manifest.
     * @param  string  $checksumOnDisk  SHA-256 hex digest of the package zip.
     * @param  string  $expectedChecksum  The detached checksum from the operator.
     *
     * @throws ControlPlaneException On any preflight failure.
     */
    public function preflight(
        string $operationId,
        array $manifest,
        string $checksumOnDisk,
        string $expectedChecksum,
    ): void {
        // 1. Manifest validation
        $this->manifest->validate($manifest);

        // 2. Checksum comparison (constant-time)
        if (! hash_equals($expectedChecksum, $checksumOnDisk)) {
            throw new ControlPlaneException(
                'Bootstrap package checksum mismatch: package integrity cannot be verified.',
            );
        }

        // 3. Layout validation
        $this->layout->validate();

        // 4. Control root resolution
        $controlRoot = $this->controlRoot->resolve($this->layout, $operationId);

        // 5. No concurrent updates (legacy or v2)
        $this->assertNoActiveUpdates();

        // 6. No existing recovery markers
        if ($this->recovery->isRequired($operationId)) {
            throw new ControlPlaneException(
                "Operation {$operationId} already has a recovery marker; resolve before re-attempting.",
            );
        }

        // 7. proc_open availability
        if (! function_exists('proc_open')) {
            throw new ControlPlaneException(
                'proc_open is required for post-bootstrap cache regeneration but is disabled.',
            );
        }

        // 8. Same-filesystem check: live backend and its parent (for atomic rename)
        $backend = $this->layout->backendPath();
        $parent = $this->paths->normalize(dirname($backend));

        if (is_dir($backend) && is_dir($parent)) {
            $this->layout->assertSameFilesystem($backend, $parent, 'live backend', 'backend parent');
        }

        // 9. Disk space check (require 2x the backend tree size as headroom)
        $this->assertDiskSpace($backend);

        // 10. Journal the preflight
        $this->journal->append($operationId, 'bootstrap_preflighted', [
            'package_commit' => $this->manifest->packageCommit($manifest),
            'source_version' => $this->manifest->sourceVersion($manifest),
            'checksum' => $checksumOnDisk,
            'control_root' => $controlRoot,
        ]);
    }

    /**
     * Create and populate the staging directory from an extracted package tree.
     *
     * @param  string  $extractedPath  Absolute path to the extracted backend tree.
     * @param  array<string, mixed>  $manifest  Validated bootstrap manifest.
     * @return string The absolute staging directory path.
     *
     * @throws ControlPlaneException On staging failure.
     */
    public function stage(
        string $operationId,
        string $extractedPath,
        array $manifest,
        BackendOperationPurpose $purpose = BackendOperationPurpose::Bootstrap,
    ): string {
        $plan = BackendStagingPlan::fromManifest($manifest, $purpose);
        if ($purpose === BackendOperationPurpose::CombinedCutover) {
            $backendManifest = is_array($manifest['backend'] ?? null) ? $manifest['backend'] : [];
            $expectedChecksum = (string) ($backendManifest['checksum'] ?? '');
            $inventory = is_array($backendManifest['inventory'] ?? null) ? $backendManifest['inventory'] : [];
            $actualChecksum = (new InventoryDigest)->compute($extractedPath, $inventory);
            if ($expectedChecksum === '' || ! hash_equals($expectedChecksum, $actualChecksum)) {
                throw new ControlPlaneException('Extracted backend checksum does not match backend.checksum; refusing staging.');
            }
        }
        $backend = $this->layout->backendPath();
        $parent = $this->paths->normalize(dirname($backend));
        $stageSegment = $plan->stageSegment($operationId);
        $stageDir = $parent.'/'.$stageSegment;

        $this->paths->assertSafeSegment($stageSegment, 'backend stage directory');

        if (is_dir($stageDir)) {
            throw new ControlPlaneException("Bootstrap staging directory already exists: {$stageDir}");
        }

        if (! @rename($extractedPath, $stageDir)) {
            throw new ControlPlaneException("Unable to move extracted tree to staging: {$stageDir}");
        }

        // Copy mutable state into staging
        $this->copyMutableState($backend, $stageDir);

        // Remove bootstrap cache from staging
        $this->clearBootstrapCache($stageDir);

        // Record identity marker on the staged tree
        $this->identity->record(
            $stageDir,
            DirectoryRole::Stage,
            $operationId,
            $plan->buildId,
            $plan->identityExtra,
        );

        $this->journal->append($operationId, 'bootstrap_staged', [
            'stage_dir' => $stageDir,
            'snapshot_segment' => $plan->snapshotSegment($operationId),
            'build_id' => $plan->buildId,
            'purpose' => $purpose->value,
        ]);

        return $stageDir;
    }

    /**
     * Execute the atomic two-rename swap: live → snapshot, stage → live.
     *
     * @return array{snapshot: string, live: string} The resulting paths.
     *
     * @throws ControlPlaneException On rename failure (triggers compensation).
     */
    public function swap(
        string $operationId,
        string $stageDir,
        BackendOperationPurpose $purpose = BackendOperationPurpose::Bootstrap,
    ): array {
        $backend = $this->layout->backendPath();
        $parent = $this->paths->normalize(dirname($backend));
        $snapshotSegment = $purpose->snapshotPrefix().$operationId;
        $snapshotDir = $parent.'/'.$snapshotSegment;

        $this->paths->assertSafeSegment($snapshotSegment, 'backend snapshot directory');
        $this->assertStagePurpose($stageDir, $purpose);

        // Capture identity of the live tree before moving it. The returned full
        // record remains authoritative after rename; its path is the immutable
        // marker value, not the snapshot's current filesystem location.
        $priorIdentity = $this->identity->captureOrCreate(
            $backend,
            DirectoryRole::Live,
            $operationId,
            $this->currentBuildId(),
            ['role_before_bootstrap' => 'live'],
        );
        $this->journal->append($operationId, 'backend_prior_identity_captured', [
            'identity' => $priorIdentity,
        ]);

        $beforeLiveToSnapshot = $purpose === BackendOperationPurpose::CombinedCutover
            ? 'before_backend_live_to_snapshot'
            : JournalPhase::BEFORE_LIVE_TO_SNAPSHOT;
        $liveMovedToSnapshot = $purpose === BackendOperationPurpose::CombinedCutover
            ? 'backend_live_moved_to_snapshot'
            : JournalPhase::LIVE_MOVED_TO_SNAPSHOT;
        $beforeStageToLive = $purpose === BackendOperationPurpose::CombinedCutover
            ? 'before_backend_stage_to_live'
            : JournalPhase::BEFORE_STAGE_TO_LIVE;
        $stageMovedToLive = $purpose === BackendOperationPurpose::CombinedCutover
            ? JournalPhase::BACKEND_MOVED_TO_LIVE
            : JournalPhase::STAGE_MOVED_TO_LIVE;

        // Phase: before first rename
        $this->journal->append($operationId, $beforeLiveToSnapshot, [
            'live' => $backend,
            'snapshot_target' => $snapshotDir,
        ]);

        // First rename: live → snapshot
        if (! @rename($backend, $snapshotDir)) {
            $abortedPreSwap = $purpose === BackendOperationPurpose::CombinedCutover
                ? 'backend_aborted_pre_swap'
                : JournalPhase::ABORTED_PRE_SWAP;
            $this->journal->append($operationId, $abortedPreSwap);

            throw new ControlPlaneException(
                "First rename failed (live → snapshot): {$backend} → {$snapshotDir}",
            );
        }

        FaultInjection::recordRename();
        $this->journal->append($operationId, $liveMovedToSnapshot);

        // Phase: before second rename
        $this->journal->append($operationId, $beforeStageToLive, [
            'stage' => $stageDir,
            'live_target' => $backend,
        ]);

        // Second rename: stage → live
        if (! @rename($stageDir, $backend)) {
            // Compensating rename: snapshot → live
            $compStarted = $purpose === BackendOperationPurpose::CombinedCutover
                ? 'backend_compensation_started'
                : JournalPhase::COMPENSATION_STARTED;
            $compSucceeded = $purpose === BackendOperationPurpose::CombinedCutover
                ? 'backend_compensation_succeeded'
                : JournalPhase::COMPENSATION_SUCCEEDED;
            $this->journal->append($operationId, $compStarted);

            if (@rename($snapshotDir, $backend)) {
                FaultInjection::recordRename();
                $this->journal->append($operationId, $compSucceeded);

                throw new ControlPlaneException(
                    "Second rename failed (stage → live); compensation succeeded. Stage dir: {$stageDir}",
                );
            }

            // Compensation also failed: recovery required
            $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED);
            $this->recovery->markRequired($operationId, [
                'reason' => 'second_rename_and_compensation_failed',
                'snapshot' => $snapshotDir,
                'stage' => $stageDir,
                'live_target' => $backend,
            ]);

            throw new ControlPlaneException(
                "CRITICAL: Both second rename and compensation failed. Recovery marker written for operation {$operationId}.",
            );
        }

        FaultInjection::recordRename();
        // A/F4: test-only crash window after stage → live, before the durable
        // BACKEND_MOVED_TO_LIVE phase. Resume must prove snapshot=old exactly.
        FaultInjection::maybeThrow('after_backend_stage_to_live_rename');
        $this->journal->append($operationId, $stageMovedToLive);

        return ['snapshot' => $snapshotDir, 'live' => $backend];
    }

    /**
     * Reconcile a combined backend swap from exact directory identities.
     *
     * @param  array<string, mixed>  $stageIdentity
     * @param  array<string, mixed>  $snapshotIdentity
     * @return array{snapshot: string, live: string}
     */
    public function reconcileCombinedSwap(
        string $operationId,
        string $stageDir,
        array $stageIdentity,
        array $snapshotIdentity,
    ): array {
        $backend = $this->layout->backendPath();
        $snapshotDir = dirname($backend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
        $liveExists = is_dir($backend);
        $stageExists = is_dir($stageDir);
        $snapshotExists = is_dir($snapshotDir);

        if (! $this->isFullIdentityRecord($stageIdentity)
            || ! $this->isFullIdentityRecord($snapshotIdentity)) {
            throw new ControlPlaneException('Combined backend reconciliation requires full identity records.');
        }

        $hasRenameProvenance = $this->journal->hasPhase($operationId, 'backend_live_moved_to_snapshot')
            && $this->journal->hasPhase($operationId, 'before_backend_stage_to_live');

        if ($snapshotExists && (! $liveExists || ! $stageExists) && ! $hasRenameProvenance) {
            throw new ControlPlaneException('Combined backend reconciliation requires rename-boundary journal provenance.');
        }

        if ($liveExists && ! $stageExists && $snapshotExists
            && $this->identity->matchesRecord($backend, $stageIdentity)
            && $this->identity->matchesRecord($snapshotDir, $snapshotIdentity)) {
            if (! $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE)) {
                $this->journal->append($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE, ['reconciled' => true]);
            }

            return ['snapshot' => $snapshotDir, 'live' => $backend];
        }

        if (! $liveExists && $stageExists && $snapshotExists
            && $this->identity->matchesRecord($stageDir, $stageIdentity)
            && $this->identity->matchesRecord($snapshotDir, $snapshotIdentity)) {
            if (! @rename($stageDir, $backend)) {
                throw new ControlPlaneException('Unable to finish reconciled backend stage-to-live rename.');
            }
            FaultInjection::recordRename();
            $this->journal->append($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE, ['reconciled' => true]);

            return ['snapshot' => $snapshotDir, 'live' => $backend];
        }

        if ($liveExists && $stageExists && ! $snapshotExists) {
            if ($hasRenameProvenance) {
                throw new ControlPlaneException('Combined backend reconciliation has rename-boundary phases inconsistent with fresh topology.');
            }

            if (! $this->identity->matchesRecord($backend, $snapshotIdentity)
                || ! $this->identity->matchesRecord($stageDir, $stageIdentity)) {
                throw new ControlPlaneException('Combined backend fresh-topology identity mismatch; refusing before rename.');
            }

            return $this->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);
        }

        throw new ControlPlaneException('Combined backend filesystem state is ambiguous; recovery required.');
    }

    /** @param array<string, mixed> $identity */
    private function isFullIdentityRecord(array $identity): bool
    {
        foreach (['role', 'operation_id', 'build_id', 'digest', 'path'] as $field) {
            if (! is_string($identity[$field] ?? null) || $identity[$field] === '') {
                return false;
            }
        }

        return true;
    }

    /**
     * Run post-swap validation: config check, cache regeneration, probes.
     *
     * @param  array<string, mixed>  $manifest
     * @return array<string, mixed> Validation results.
     *
     * @throws ControlPlaneException On critical validation failure.
     */
    public function postSwapValidation(string $operationId, array $manifest): array
    {
        $backend = $this->layout->backendPath();
        $results = [];

        // 1. Verify .env exists
        $envPath = $backend.'/.env';
        $results['env_exists'] = is_file($envPath);

        if (! $results['env_exists']) {
            throw new ControlPlaneException('Post-swap validation: .env is missing from the new live backend.');
        }

        // 2. Verify artisan exists
        $artisanPath = $backend.'/artisan';
        $results['artisan_exists'] = is_file($artisanPath);

        if (! $results['artisan_exists']) {
            throw new ControlPlaneException('Post-swap validation: artisan is missing from the new live backend.');
        }

        // 3. Verify vendor/autoload.php
        $autoloadPath = $backend.'/vendor/autoload.php';
        $results['autoload_exists'] = is_file($autoloadPath);

        if (! $results['autoload_exists']) {
            throw new ControlPlaneException('Post-swap validation: vendor/autoload.php is missing from the new live backend.');
        }

        // 4. Identity marker intact
        $this->identity->assertIntact($backend);
        $results['identity_intact'] = true;

        $phase = $this->journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE)
            ? JournalPhase::BACKEND_POST_SWAP_VALIDATED
            : 'bootstrap_post_swap_validated';
        $this->journal->append($operationId, $phase, $results);

        return $results;
    }

    /**
     * Regenerate Laravel caches against the current live backend.
     *
     * @return array<int, string>
     */
    public function regenerateCaches(string $operationId): array
    {
        $backend = $this->layout->backendPath();
        $artisan = $backend.'/artisan';
        if (! is_file($artisan)) {
            throw new ControlPlaneException('Cannot regenerate backend caches without artisan.');
        }

        $commands = [
            ['optimize:clear'],
            ['config:cache'],
            ['route:cache'],
            ['view:cache'],
            ['event:cache'],
        ];
        $ran = [];
        foreach ($commands as $arguments) {
            $process = new Process(
                ['php', $artisan, ...$arguments],
                $backend,
                null,
                null,
                (int) config('updater.process_timeout', 600),
            );
            $process->run();
            if (! $process->isSuccessful() && $arguments[0] !== 'event:cache') {
                throw new ControlPlaneException('Backend cache regeneration failed: '.$arguments[0]);
            }
            $ran[] = $arguments[0];
        }

        $this->journal->append($operationId, JournalPhase::BACKEND_CACHES_REGENERATED, ['commands' => $ran]);

        return $ran;
    }

    /**
     * Write a provisional receipt after successful bootstrap install.
     *
     * @param  array<string, mixed>  $manifest
     * @param  array<string, mixed>  $validationResults
     */
    public function writeProvisionalReceipt(
        string $operationId,
        array $manifest,
        string $checksum,
        string $snapshotIdentity,
        array $validationResults,
    ): string {
        $controlRoot = $this->controlRoot->configured();
        $receiptPath = $this->paths->joinContained($controlRoot, 'bootstrap receipt', 'recovery', $operationId.'-receipt.json');

        $receipt = [
            'type' => 'provisional_bootstrap_receipt',
            'operation_id' => $operationId,
            'installed_commit' => $this->manifest->packageCommit($manifest),
            'source_version' => $this->manifest->sourceVersion($manifest),
            'bootstrap_checksum' => $checksum,
            'updater_protocol' => $this->manifest->installedProtocol($manifest),
            'snapshot_identity' => $snapshotIdentity,
            'journal_phases' => $this->journal->reconcile($operationId)['phases'] ?? [],
            'validation_results' => $validationResults,
            'provisional' => true,
            'authenticated_by' => null,
            'finalized_at' => null,
            'created_at' => now()->toIso8601String(),
        ];

        $this->files->writeJson($receiptPath, $receipt, 0600);

        $this->journal->append($operationId, 'bootstrap_receipt_written', [
            'receipt_path' => $receiptPath,
            'provisional' => true,
        ]);

        return $receiptPath;
    }

    /**
     * Rollback: restore the pre-bootstrap snapshot as the live backend.
     *
     * @param  array<string, mixed>|null  $expectedSnapshotIdentity  Exact identity
     *                                                               the snapshot tree must carry before restore (manifest
     *                                                               backend_snapshot_identity / backend_prior_identity). When
     *                                                               provided, a tampered/replaced snapshot aborts to recovery before
     *                                                               the first rollback rename. Null preserves legacy behavior.
     *
     * @throws ControlPlaneException On rollback failure.
     */
    public function rollback(
        string $operationId,
        BackendOperationPurpose $purpose = BackendOperationPurpose::Bootstrap,
        ?array $expectedSnapshotIdentity = null,
    ): void {
        $backend = $this->layout->backendPath();
        $parent = $this->paths->normalize(dirname($backend));
        $snapshotSegment = $purpose->snapshotPrefix().$operationId;
        $snapshotDir = $parent.'/'.$snapshotSegment;
        $asideDir = $parent.'/backend.bootstrap-aside.'.$operationId;

        $this->paths->assertSafeSegment($snapshotSegment, 'backend rollback snapshot directory');
        $this->assertRollbackPurpose($operationId, $purpose);

        // F5/B: Crash convergence. A crash after the second rollback rename
        // (snapshot → live) but before mutable-state restore / completion phase
        // leaves the snapshot already moved to live. On resume the snapshot is
        // missing, the aside (former new live) is present, and live now carries
        // the restored pre-cutover identity. Finish the mutable restore + cache
        // clear + completion phase instead of hard-failing on the missing
        // snapshot. Marker-first (journal-driven), like the forward swap.
        if ($this->resumeRollbackConvergence(
            $operationId,
            $purpose,
            $backend,
            $snapshotDir,
            $asideDir,
            $expectedSnapshotIdentity,
        )) {
            return;
        }

        if (! is_dir($snapshotDir)) {
            throw new ControlPlaneException(
                "Cannot rollback: backend snapshot does not exist: {$snapshotDir}",
            );
        }

        // C/NEW: Validate the snapshot's exact identity before the first rollback
        // rename. A tampered/replaced pre-cutover snapshot must never be restored
        // as live; abort to recovery so the operator can reconcile.
        if ($expectedSnapshotIdentity !== null
            && ! $this->identity->matchesRecord($snapshotDir, $expectedSnapshotIdentity)) {
            $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED, [
                'reason' => 'rollback_snapshot_identity_mismatch',
                'snapshot' => $snapshotDir,
            ]);
            $this->recovery->markRequired($operationId, [
                'reason' => 'rollback_snapshot_identity_mismatch',
                'snapshot' => $snapshotDir,
                'live_target' => $backend,
            ]);

            throw new ControlPlaneException(
                'Backend rollback snapshot identity does not match the recorded pre-cutover identity: '.$snapshotDir,
            );
        }

        // Preserve current mutable state before rollback
        $mutableBackup = $parent.'/backend.rollback-mutable.'.$operationId;

        if (! is_dir($mutableBackup)) {
            @mkdir($mutableBackup, 0700, true);
        }

        $this->preserveMutableState($backend, $mutableBackup);

        $beforeLiveToRollback = $purpose === BackendOperationPurpose::CombinedCutover
            ? 'before_backend_live_to_rollback'
            : JournalPhase::BEFORE_LIVE_TO_ROLLBACK;
        $liveMovedToRollback = $purpose === BackendOperationPurpose::CombinedCutover
            ? 'backend_live_moved_to_rollback'
            : JournalPhase::LIVE_MOVED_TO_ROLLBACK;
        $beforeRollbackToLive = $purpose === BackendOperationPurpose::CombinedCutover
            ? 'before_backend_rollback_to_live'
            : JournalPhase::BEFORE_ROLLBACK_TO_LIVE;
        $rollbackMovedToLive = $purpose === BackendOperationPurpose::CombinedCutover
            ? JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE
            : JournalPhase::ROLLBACK_MOVED_TO_LIVE;

        $this->journal->append($operationId, $beforeLiveToRollback, [
            'live' => $backend,
            'rollback_target' => $snapshotDir,
        ]);

        // Rename current live aside
        if (! @rename($backend, $asideDir)) {
            $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED);
            $this->recovery->markRequired($operationId, [
                'reason' => 'rollback_first_rename_failed',
                'live' => $backend,
                'aside_target' => $asideDir,
            ]);

            throw new ControlPlaneException(
                "Rollback first rename failed (live → aside): {$backend} → {$asideDir}",
            );
        }

        FaultInjection::recordRename();
        $this->journal->append($operationId, $liveMovedToRollback);

        // Restore snapshot as live
        $this->journal->append($operationId, $beforeRollbackToLive, [
            'snapshot' => $snapshotDir,
            'live_target' => $backend,
        ]);

        if (! @rename($snapshotDir, $backend)) {
            // Compensation: put aside back as live
            $this->journal->append($operationId, JournalPhase::COMPENSATION_STARTED);

            if (@rename($asideDir, $backend)) {
                FaultInjection::recordRename();
                $this->journal->append($operationId, JournalPhase::COMPENSATION_SUCCEEDED);

                throw new ControlPlaneException(
                    "Rollback second rename failed; compensation succeeded. Snapshot: {$snapshotDir}",
                );
            }

            $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED);
            $this->recovery->markRequired($operationId, [
                'reason' => 'rollback_second_rename_and_compensation_failed',
                'aside' => $asideDir,
                'snapshot' => $snapshotDir,
                'live_target' => $backend,
            ]);

            throw new ControlPlaneException(
                "CRITICAL: Both rollback second rename and compensation failed. Recovery marker written for operation {$operationId}.",
            );
        }

        FaultInjection::recordRename();
        FaultInjection::runAction('after_backend_rollback_second_rename_before_verify');

        // Fixup 07#3: exact-verify the freshly-renamed live against the
        // recorded pre-cutover identity. A tampered/replaced snapshot that
        // survived the rename-pair must abort to recovery before mutable
        // restore, cache clear, or completion phase can run.
        if ($expectedSnapshotIdentity !== null
            && ! $this->identity->matchesRecord($backend, $expectedSnapshotIdentity)) {
            $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED, [
                'reason' => 'rollback_restored_live_identity_mismatch',
                'live' => $backend,
            ]);
            $this->recovery->markRequired($operationId, [
                'reason' => 'rollback_restored_live_identity_mismatch',
                'live' => $backend,
            ]);

            throw new ControlPlaneException(
                'Restored backend live identity does not match the recorded pre-cutover identity after rollback rename.'
            );
        }

        // F5/B: Test-only crash window. A crash here (after the second rollback
        // rename succeeded, before mutable restore / completion phase) is the
        // convergence target of resumeRollbackConvergence(). No-op outside tests.
        FaultInjection::maybeThrow('after_backend_rollback_second_rename');

        // Fixup 07#3: tamper-and-recover hook. Tests use this to swap the
        // freshly-renamed live with an attacker tree between rename and mutable
        // restore, proving the post-rename identity check rejects before any
        // completion phase runs.
        FaultInjection::maybeThrow('after_rollback_second_rename_post_verify');

        // F5: Reapply preserved mutable state and clear caches BEFORE appending
        // the rollback completion phase. A crash between the rename and the
        // mutable-state restore must not skip the restore on resume.
        $this->copyMutableState($mutableBackup, $backend);

        // Clear bootstrap cache in restored tree
        $this->clearBootstrapCache($backend);

        $this->journal->append($operationId, $rollbackMovedToLive);

        // F5: The shared terminal ROLLED_BACK phase is only appended for
        // bootstrap operations. For CombinedCutover, the facade appends
        // ROLLED_BACK after the frontend inverse swap is durable, so a crash
        // after the frontend rollback's second rename can still converge.
        if ($purpose !== BackendOperationPurpose::CombinedCutover) {
            $this->journal->append($operationId, JournalPhase::ROLLED_BACK, [
                'restored_from' => $purpose->value.' snapshot',
                'aside_dir' => $asideDir,
            ]);
        }
    }

    /**
     * Generate a unique operation ID for a bootstrap run.
     */
    public function generateOperationId(): string
    {
        return 'bootstrap-'.bin2hex(random_bytes(8)).'-'.time();
    }

    /**
     * Converge a backend rollback that crashed after the second rename
     * (snapshot → live) but before mutable-state restore / completion phase.
     *
     * Recognizes the deterministic post-second-rename state — snapshot missing
     * (moved to live), aside (former new live) present, live present and (when
     * provided) carrying the expected pre-cutover identity — and finishes the
     * mutable restore + cache clear + completion phase that the crashed
     * invocation skipped. Marker-first via the journal: the second-rename
     * intent phase must be present and the completion phase absent.
     *
     * Returns true when convergence completed (resume finished the rollback);
     * false when the current state is not this crash window (caller proceeds
     * with normal rollback, existence/recovery handling, or recovery).
     *
     * @param  array<string, mixed>|null  $expectedSnapshotIdentity
     */
    private function resumeRollbackConvergence(
        string $operationId,
        BackendOperationPurpose $purpose,
        string $backend,
        string $snapshotDir,
        string $asideDir,
        ?array $expectedSnapshotIdentity,
    ): bool {
        $rollbackMovedToLive = $purpose === BackendOperationPurpose::CombinedCutover
            ? JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE
            : JournalPhase::ROLLBACK_MOVED_TO_LIVE;

        if ($this->journal->hasPhase($operationId, $rollbackMovedToLive)) {
            $authoritativeIdentity = $expectedSnapshotIdentity
                ?? $this->journalIdentity($operationId, 'backend_prior_identity_captured');
            if (! $this->isFullIdentityRecord($authoritativeIdentity)
                || ! is_dir($backend)
                || ! $this->identity->matchesRecord($backend, $authoritativeIdentity)) {
                $this->markRollbackRecovery(
                    $operationId,
                    'rollback_completed_live_identity_mismatch',
                    $backend,
                    $snapshotDir,
                    $asideDir,
                );

                throw new ControlPlaneException(
                    'Completed backend rollback live identity does not match authoritative prior identity.'
                );
            }

            if ($purpose === BackendOperationPurpose::Bootstrap
                && ! $this->journal->hasPhase($operationId, JournalPhase::ROLLED_BACK)) {
                $this->journal->append($operationId, JournalPhase::ROLLED_BACK, [
                    'restored_from' => $purpose->value.' snapshot',
                    'aside_dir' => $asideDir,
                    'reconciled' => true,
                ]);
            }

            return true;
        }

        $secondRenameIntent = $purpose === BackendOperationPurpose::CombinedCutover
            ? 'before_backend_rollback_to_live'
            : JournalPhase::BEFORE_ROLLBACK_TO_LIVE;

        $snapshotMissing = ! is_dir($snapshotDir);
        $asidePresent = is_dir($asideDir);
        $livePresent = is_dir($backend);

        if (! $snapshotMissing || ! $asidePresent || ! $livePresent) {
            return false; // not the post-second-rename window
        }

        // The second-rename intent must have been journaled; without it the
        // missing snapshot is ambiguous (not a crashed restore).
        if (! $this->journal->hasPhase($operationId, $secondRenameIntent)) {
            return false;
        }

        // Require the restored live tree to carry the exact persisted
        // pre-cutover identity. Bootstrap can recover the independently journaled
        // full record captured before swap; combined callers supply it directly.
        $authoritativeIdentity = $expectedSnapshotIdentity
            ?? $this->journalIdentity($operationId, 'backend_prior_identity_captured');
        if (! $this->isFullIdentityRecord($authoritativeIdentity)
            || ! $this->identity->matchesRecord($backend, $authoritativeIdentity)) {
            $this->markRollbackRecovery(
                $operationId,
                'rollback_convergence_identity_mismatch',
                $backend,
                $snapshotDir,
                $asideDir,
            );

            throw new ControlPlaneException(
                'Rollback convergence live identity does not match the recorded pre-cutover identity.'
            );
        }

        $parent = $this->paths->normalize(dirname($backend));
        $mutableBackup = $parent.'/backend.rollback-mutable.'.$operationId;

        // Complete the mutable-state restore + cache clear + completion phase
        // that the crashed invocation skipped. Idempotent: copyMutableState and
        // clearBootstrapCache are safe to re-run.
        $this->copyMutableState($mutableBackup, $backend);
        $this->clearBootstrapCache($backend);
        $this->journal->append($operationId, $rollbackMovedToLive, ['converged' => true]);

        return true;
    }

    /** @return array<string, mixed>|null */
    private function journalIdentity(string $operationId, string $phase): ?array
    {
        $identity = null;
        foreach ($this->journal->entries($operationId) as $entry) {
            if (($entry['phase'] ?? null) !== $phase) {
                continue;
            }

            $payload = $entry['payload'] ?? null;
            if (is_array($payload) && is_array($payload['identity'] ?? null)) {
                $identity = $payload['identity'];
            }
        }

        return $identity;
    }

    private function markRollbackRecovery(
        string $operationId,
        string $reason,
        string $backend,
        string $snapshotDir,
        string $asideDir,
    ): void {
        $context = [
            'reason' => $reason,
            'live' => $backend,
            'snapshot' => $snapshotDir,
            'aside' => $asideDir,
        ];
        $this->journal->append($operationId, JournalPhase::RECOVERY_REQUIRED, $context);
        $this->recovery->markRequired($operationId, $context);
    }

    /**
     * Copy .env and storage/ from source to target.
     */
    private function copyMutableState(string $source, string $target): void
    {
        $envSource = $source.'/.env';
        $envTarget = $target.'/.env';

        if (is_file($envSource)) {
            if (! @copy($envSource, $envTarget)) {
                throw new ControlPlaneException("Unable to copy .env from {$source} to {$target}");
            }
        }

        $storageSource = $source.'/storage';
        $storageTarget = $target.'/storage';

        if (is_dir($storageSource)) {
            $this->recursiveCopy($storageSource, $storageTarget);
        }

        // Layout-aware media: for split-domain, copy public/storage symlink or directory
        if ($this->layout->mediaIsInTree()) {
            $mediaSource = $source.'/public/storage';
            $mediaTarget = $target.'/public/storage';

            if (is_link($mediaSource)) {
                $linkTarget = readlink($mediaSource);

                if ($linkTarget !== false) {
                    @symlink($linkTarget, $mediaTarget);
                }
            } elseif (is_dir($mediaSource)) {
                $this->recursiveCopy($mediaSource, $mediaTarget);
            }
        }
    }

    /**
     * Preserve mutable state (for rollback) without destroying the source.
     */
    private function preserveMutableState(string $source, string $backupDir): void
    {
        $envSource = $source.'/.env';

        if (is_file($envSource)) {
            @copy($envSource, $backupDir.'/.env');
        }

        $storageSource = $source.'/storage';

        if (is_dir($storageSource)) {
            $this->recursiveCopy($storageSource, $backupDir.'/storage');
        }
    }

    private function clearBootstrapCache(string $treeDir): void
    {
        $cacheDir = $treeDir.'/bootstrap/cache';

        if (! is_dir($cacheDir)) {
            return;
        }

        $files = glob($cacheDir.'/*.php') ?: [];

        foreach ($files as $file) {
            @unlink($file);
        }
    }

    private function assertNoActiveUpdates(): void
    {
        $activeStatuses = (array) config('updater.v2.legacy_active_statuses', []);

        if ($activeStatuses === []) {
            return;
        }

        $hasActive = SystemUpdate::query()
            ->whereIn('status', $activeStatuses)
            ->exists();

        if ($hasActive) {
            throw new ControlPlaneException(
                'Cannot bootstrap while a legacy update is queued or running.',
            );
        }
    }

    private function assertDiskSpace(string $path): void
    {
        if (! is_dir($path)) {
            return;
        }

        $free = @disk_free_space($path);

        if ($free === false) {
            return; // Cannot determine; proceed with caution.
        }

        // Estimate needed: 2x the current backend size as minimum headroom.
        $needed = $this->directorySize($path) * 2;

        if ($free < $needed) {
            $freeMb = round($free / 1024 / 1024, 1);
            $neededMb = round($needed / 1024 / 1024, 1);

            throw new ControlPlaneException(
                "Insufficient disk space for bootstrap: {$freeMb}MB free, need at least {$neededMb}MB.",
            );
        }
    }

    private function directorySize(string $path): int
    {
        $size = 0;
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS),
        );

        foreach ($iterator as $file) {
            if ($file->isFile()) {
                $size += $file->getSize();
            }
        }

        return $size;
    }

    private function recursiveCopy(string $source, string $target): void
    {
        if (! is_dir($source)) {
            return;
        }

        if (! is_dir($target)) {
            @mkdir($target, 0755, true);
        }

        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($source, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::SELF_FIRST,
        );

        foreach ($iterator as $item) {
            $relative = substr($item->getPathname(), strlen($source) + 1);
            $destPath = $target.'/'.$relative;

            if ($item->isDir()) {
                if (! is_dir($destPath)) {
                    @mkdir($destPath, 0755, true);
                }
            } elseif ($item->isFile()) {
                $destDir = dirname($destPath);

                if (! is_dir($destDir)) {
                    @mkdir($destDir, 0755, true);
                }

                @copy($item->getPathname(), $destPath);
            }
        }
    }

    /**
     * @throws ControlPlaneException
     */
    private function assertRollbackPurpose(string $operationId, BackendOperationPurpose $purpose): void
    {
        $recordedPurpose = null;

        foreach ($this->journal->entries($operationId) as $entry) {
            if (($entry['phase'] ?? null) !== 'bootstrap_staged') {
                continue;
            }

            $payload = $entry['payload'] ?? null;
            $recordedPurpose = is_array($payload) ? ($payload['purpose'] ?? null) : null;
        }

        if (! is_string($recordedPurpose) || ! hash_equals($purpose->value, $recordedPurpose)) {
            throw new ControlPlaneException(
                'Backend rollback purpose does not match the staged operation; refusing before rename.',
            );
        }
    }

    /**
     * @throws ControlPlaneException
     */
    private function assertStagePurpose(string $stageDir, BackendOperationPurpose $purpose): void
    {
        $stageIdentity = $this->identity->identify($stageDir);
        $recordedPurpose = $stageIdentity['extra']['backend_purpose'] ?? null;

        if (! is_string($recordedPurpose) || ! hash_equals($purpose->value, $recordedPurpose)) {
            throw new ControlPlaneException(
                'Backend stage purpose does not match the requested swap purpose; refusing before rename.',
            );
        }
    }

    private function currentBuildId(): string
    {
        $versionFile = base_path('../VERSION');

        if (is_file($versionFile)) {
            return trim((string) file_get_contents($versionFile));
        }

        return config('updater.current_version', '0.0.0');
    }
}
