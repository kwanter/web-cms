<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\BackendOperationPurpose;
use App\Services\Updater\V2\BootstrapService;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\DirectoryRole;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\InventoryDigest;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\RecoveryMarker;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

/**
 * Phase A: claim + stage orchestration for updater-v2.
 *
 * Stateless (no lock acquisition, no mutation-window state). The coordinator
 * invokes this from inside the held-lock window and opens the mutation window
 * before stageFiles(). Two coordinator-owned capabilities are injected as
 * closures because they touch state the phase must not hold:
 *
 * - resolvePriorLiveIdentity: reads live-tree identity + journal history
 *   (Reconcile territory; kept in the coordinator).
 * - atomicRename: the rename boundary primitive (coordinator owns it until
 *   the RenameBoundary phase is extracted).
 */
final class StagePhase
{
    /** @var \Closure(string, string): array<string, mixed> */
    private readonly \Closure $resolvePriorLiveIdentity;

    /** @var \Closure(string, string, string): bool */
    private readonly \Closure $atomicRename;

    public function __construct(
        private readonly ControlRoot $controlRoot,
        private readonly LayoutMap $layout,
        private readonly Journal $journal,
        private readonly DirectoryIdentity $identities,
        private readonly FrontendStageValidator $validator,
        private readonly OperationPersistence $persistence,
        private readonly RecoveryMarker $recovery,
        \Closure $resolvePriorLiveIdentity,
        \Closure $atomicRename,
    ) {
        $this->resolvePriorLiveIdentity = $resolvePriorLiveIdentity;
        $this->atomicRename = $atomicRename;
    }

    /**
     * @return array{mode: string, operation_id: string}
     */
    public function claimStage(int $updateId, string $artifactPath): array
    {
        // Step 1: durable pending claim (row, with op id + exact tuple) BEFORE
        // any identity marker or external journal write.
        $pending = DB::transaction(function () use ($updateId, $artifactPath): array {
            $update = $this->persistence->lockRow($updateId);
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
            $pendingSnapshot['tuple_digest'] = IdentityAssertions::canonicalPendingDigest($pendingSnapshot);
            $pendingSnapshot['manifest_digest'] = IdentityAssertions::canonicalManifestDigest(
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
        $priorLive = ($this->resolvePriorLiveIdentity)($operationId, $tuple['live_build_id']);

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
    public function completeClaimIfNeeded(int $updateId, string $artifactPath): void
    {
        $update = $this->persistence->loadRow($updateId);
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
            $priorLive = ($this->resolvePriorLiveIdentity)($operationId, (string) $pending['live_build_id']);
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
    public function completeClaim(int $updateId, string $artifactPath, array $tuple, array $priorLive): void
    {
        IdentityAssertions::assertFullIdentityRecord($priorLive, 'prior_live_identity');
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
        $claimed['tuple_digest'] = IdentityAssertions::canonicalClaimedDigest($claimed);
        $claimed['manifest_digest'] = IdentityAssertions::canonicalManifestDigest(
            $claimed['package_kind'],
            $claimed['requires_updater_protocol'],
            $claimed['version'],
        );

        DB::transaction(function () use ($updateId, $artifactPath, $claimed, $priorLive): void {
            $update = $this->persistence->lockRow($updateId);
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

    /**
     * @return array{operation_id: string, stage_dir: string, build_id: string}
     */
    public function stageFiles(int $updateId, string $artifactPath): array
    {
        $update = $this->persistence->lockRow($updateId);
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

    /**
     * Revalidate the exact pending/claimed tuple. Recomputes the canonical
     * manifest digest from current fields; does not trust a stored digest alone.
     * When requireClaimedJournal is true, a missing CLAIMED entry fails closed
     * (never silently disables validation).
     *
     * @param  array<string, mixed>  $manifest
     */
    public function assertExactTuple(string $operationId, array $manifest, string $callerArtifactPath, bool $requireClaimedJournal = false): void
    {
        // Prefer immutable snapshots — never trust only loose mutated fields.
        $claimedSnap = $manifest['claimed_snapshot'] ?? null;
        $pendingSnap = $manifest['pending_snapshot'] ?? null;
        if (is_array($claimedSnap)) {
            IdentityAssertions::assertClaimedSnapshotFields($manifest, $callerArtifactPath);
        } elseif (is_array($pendingSnap) && ! $requireClaimedJournal) {
            IdentityAssertions::assertPendingSnapshotFields($manifest, $callerArtifactPath);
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
        $recomputed = IdentityAssertions::canonicalManifestDigest($kind, $protocol, $version);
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
     * @return array<string, mixed>
     */
    private function computeTuple(SystemUpdate $update, string $artifactPath, string $checksum, string $operationId): array
    {
        $existing = $this->manifest($update);
        $kind = $existing['package_kind'] ?? null;
        $protocol = $existing['requires_updater_protocol'] ?? null;
        $version = $existing['version'] ?? $update->version;
        $manifestDigest = IdentityAssertions::canonicalManifestDigest($kind, $protocol, $version);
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

    /** @param array<string, mixed> $manifest */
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
        $recomputed = IdentityAssertions::canonicalPendingDigest($pending);
        if (! hash_equals((string) ($pending['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('pending_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }

    /** @param array<string, mixed> $manifest */
    private function assertMatchesClaimedSnapshot(array $manifest, string $callerArtifactPath, SystemUpdate $update): void
    {
        $claimed = $manifest['claimed_snapshot'] ?? null;
        if (! is_array($claimed)) {
            throw new ControlPlaneException('Immutable claimed_snapshot is missing; refusing.');
        }
        IdentityAssertions::assertFullIdentityRecord($claimed['prior_live_identity'] ?? [], 'claimed_snapshot.prior_live_identity');
        if ($callerArtifactPath !== '' && ! hash_equals((string) $claimed['artifact_path'], $callerArtifactPath)) {
            throw new ControlPlaneException('Caller artifact path does not match claimed_snapshot.');
        }
        $checksum = (string) ($update->checksum ?? '');
        if ($checksum === '' || ! hash_equals((string) $claimed['artifact_checksum'], $checksum)) {
            throw new ControlPlaneException('Row checksum does not match claimed_snapshot.');
        }
        $recomputed = IdentityAssertions::canonicalClaimedDigest($claimed);
        if (! hash_equals((string) ($claimed['tuple_digest'] ?? ''), $recomputed)) {
            throw new ControlPlaneException('claimed_snapshot tuple_digest mismatch against recomputed canonical digest.');
        }
    }

    /** @param array<string, mixed> $manifest */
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

            if (! ($this->atomicRename)($source, $stageDir, 'stage_extract_to_stage')) {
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

    private function hasOperation(SystemUpdate $update): bool
    {
        return $this->operationIdLoose($update) !== null;
    }

    private function operationIdLoose(SystemUpdate $update): ?string
    {
        $manifest = $this->manifest($update);
        $id = $manifest['operation_id'] ?? null;

        return is_string($id) && $id !== '' ? $id : null;
    }

    private function operationId(SystemUpdate $update): string
    {
        return (string) ($this->manifest($update)['operation_id'] ?? '');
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
}
