<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\BackendOperationPurpose;
use App\Services\Updater\V2\BootstrapService;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\DirectoryRole;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\InventoryDigest;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\RecoveryMarker;
use Illuminate\Support\Facades\File;
use Tests\TestCase;
use ValueError;

class BootstrapServiceStagingTest extends TestCase
{
    private string $sandbox;

    private string $controlRoot;

    private string $backend;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sandbox = storage_path('framework/testing/updater-v2-backend-stage/'.bin2hex(random_bytes(4)));
        $this->controlRoot = $this->sandbox.'/control-root';
        $this->backend = $this->sandbox.'/backend';
        $frontend = $this->sandbox.'/frontend';
        File::ensureDirectoryExists($this->sandbox);
        File::ensureDirectoryExists($this->backend.'/storage');
        File::ensureDirectoryExists($this->backend.'/bootstrap/cache');
        File::ensureDirectoryExists($this->backend.'/public');
        File::ensureDirectoryExists($frontend);
        file_put_contents($this->backend.'/.env', 'APP_KEY=test');
        file_put_contents($this->backend.'/live-marker', 'old-live');
        file_put_contents($this->backend.'/bootstrap/cache/packages.php', '<?php');

        config([
            'updater.control_root' => $this->controlRoot,
            'updater.backend_path' => $this->backend,
            'updater.frontend_path' => $frontend,
            'updater.v2.bootstrap.min_file_inventory' => 3,
            'updater.current_version' => '1.0.0',
        ]);

        (new ControlRoot($this->controlRoot))->ensure();
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->sandbox);
        parent::tearDown();
    }

    public function test_default_bootstrap_purpose_keeps_existing_stage_name(): void
    {
        $extracted = $this->extractedTree('bootstrap-extracted');
        $operationId = 'bootstrap-op';

        $stageDir = BootstrapService::fromConfig()->stage(
            $operationId,
            $extracted,
            $this->bootstrapManifest(),
        );

        $this->assertSame($this->sandbox.'/backend.bootstrap-stage.'.$operationId, $stageDir);
        $this->assertDirectoryExists($stageDir);
        $this->assertSame(str_repeat('a', 40), $this->identity($stageDir)['build_id']);
    }

    public function test_combined_stage_swap_and_rollback_use_pre_cutover_snapshot(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'combined-op';
        $extracted = $this->extractedTree('combined-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );

        $this->assertSame($this->sandbox.'/backend.cutover-stage.'.$operationId, $stageDir);
        $stageIdentity = $this->identity($stageDir);
        $this->assertSame(str_repeat('c', 40), $stageIdentity['build_id']);
        $this->assertSame('combined', $stageIdentity['extra']['package_kind']);
        $this->assertSame($manifest['backend']['checksum'], $stageIdentity['extra']['backend_checksum']);

        $result = $service->swap(
            $operationId,
            $stageDir,
            BackendOperationPurpose::CombinedCutover,
        );

        $expectedSnapshot = $this->sandbox.'/backend.pre-cutover.'.$operationId;
        $this->assertSame($expectedSnapshot, $result['snapshot']);
        $this->assertDirectoryExists($expectedSnapshot);
        $this->assertDirectoryDoesNotExist($this->sandbox.'/backend.pre-bootstrap.'.$operationId);
        $this->assertFileExists($this->backend.'/new-marker');
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));

        $service->rollback($operationId, BackendOperationPurpose::CombinedCutover);

        $this->assertFileExists($this->backend.'/live-marker');
        $this->assertFileDoesNotExist($this->backend.'/new-marker');
        $this->assertDirectoryDoesNotExist($expectedSnapshot);
    }

    public function test_combined_checksum_mismatch_blocks_before_any_swap(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'checksum-mismatch';
        $extracted = $this->extractedTree('checksum-mismatch-extracted');

        try {
            $service->stage(
                $operationId,
                $extracted,
                $this->combinedManifest(),
                BackendOperationPurpose::CombinedCutover,
            );
            $this->fail('Expected extracted backend checksum mismatch.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('checksum', $exception->getMessage());
        }

        $this->assertDirectoryExists($this->backend);
        $this->assertFileExists($this->backend.'/live-marker');
        $this->assertDirectoryDoesNotExist($this->sandbox.'/backend.pre-cutover.'.$operationId);
    }

    public function test_swap_rejects_purpose_mismatch_before_rename(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'purpose-mismatch';
        $extracted = $this->extractedTree('mismatch-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute($extracted, $manifest['backend']['inventory']);
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );

        try {
            $service->swap($operationId, $stageDir);
            $this->fail('Expected purpose mismatch to fail closed.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('stage purpose does not match', $exception->getMessage());
        }

        $this->assertDirectoryExists($this->backend);
        $this->assertDirectoryExists($stageDir);
        $this->assertDirectoryDoesNotExist($this->sandbox.'/backend.pre-bootstrap.'.$operationId);
        $this->assertDirectoryDoesNotExist($this->sandbox.'/backend.pre-cutover.'.$operationId);
    }

    public function test_rollback_rejects_wrong_purpose_even_when_wrong_snapshot_exists(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'rollback-purpose-mismatch';
        $extracted = $this->extractedTree('rollback-mismatch-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute($extracted, $manifest['backend']['inventory']);
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $service->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);

        $wrongSnapshot = $this->sandbox.'/backend.pre-bootstrap.'.$operationId;
        File::ensureDirectoryExists($wrongSnapshot);
        file_put_contents($wrongSnapshot.'/wrong-marker', 'must-not-restore');

        try {
            $service->rollback($operationId);
            $this->fail('Expected rollback purpose mismatch to fail closed.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('rollback purpose does not match', $exception->getMessage());
        }

        $this->assertFileExists($this->backend.'/new-marker');
        $this->assertFileDoesNotExist($this->backend.'/wrong-marker');
        $this->assertDirectoryExists($wrongSnapshot);
        $this->assertDirectoryExists($this->sandbox.'/backend.pre-cutover.'.$operationId);

        $service->rollback($operationId, BackendOperationPurpose::CombinedCutover);
    }

    public function test_rollback_post_rename_identity_mismatch_persists_recovery_before_completion(): void
    {
        // Fixup 07#3 (C residue): rollback normal path must exact-verify the
        // freshly-renamed live against the recorded pre-cutover identity before
        // any mutable restore / cache clear / completion phase. Tampering the
        // tree between rename and mutable restore must persist recovery and
        // NOT journal BACKEND_ROLLBACK_MOVED_TO_LIVE.
        $service = BootstrapService::fromConfig();
        $operationId = 'rollback-postrename-tamper';
        $extracted = $this->extractedTree('postrename-tamper-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $swap = $service->swap(
            $operationId,
            $stageDir,
            BackendOperationPurpose::CombinedCutover,
        );
        $snapshotDir = $swap['snapshot'];
        $expectedSnapshotIdentity = $this->identity($snapshotDir);

        // Arm the tamper action: replace the freshly-renamed live with an
        // attacker-controlled tree that does not match the recorded identity.
        $attacker = $this->sandbox.'/backend-attacker';
        File::ensureDirectoryExists($attacker);
        file_put_contents($attacker.'/attacker-marker', 'tampered');
        FaultInjection::armAction(
            'after_backend_rollback_second_rename_before_verify',
            function () use ($attacker): void {
                $this->assertTrue(rename($this->backend, $this->backend.'-restored-before-tamper'));
                $this->assertTrue(rename($attacker, $this->backend));
            },
        );

        try {
            $service->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $expectedSnapshotIdentity,
            );
            $this->fail('Expected tampered restored live to be rejected before completion phase.');
        } catch (ControlPlaneException $e) {
            $this->assertStringContainsString('Restored backend live identity', $e->getMessage());
        }

        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertFalse(
            $journal->hasPhase($operationId, JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE),
            'Completion phase must NOT be journaled on identity mismatch.',
        );
        $recoveryMarker = new RecoveryMarker(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertTrue(
            $recoveryMarker->isRequired($operationId),
            'Identity mismatch after rollback rename must persist durable recovery.',
        );
        FaultInjection::reset();
        if (is_dir($this->backend) && file_exists($this->backend.'/attacker-marker')) {
            File::deleteDirectory($this->backend);
        }
    }

    public function test_unsupported_purpose_value_fails_closed(): void
    {
        $this->expectException(ValueError::class);
        BackendOperationPurpose::from('unsupported');
    }

    public function test_rollback_rejects_tampered_snapshot_identity_before_restore(): void
    {
        // C/NEW: rollback must validate the snapshot's exact identity against the
        // recorded pre-cutover identity before the first rollback rename. A
        // tampered/replaced snapshot must NOT be restored as live.
        $service = BootstrapService::fromConfig();
        $operationId = 'rollback-tamper';
        $extracted = $this->extractedTree('tamper-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $swap = $service->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);

        $snapshotDir = $swap['snapshot'];
        $this->assertDirectoryExists($snapshotDir);
        $expectedSnapshotIdentity = $this->identity($snapshotDir);
        $this->assertNotEmpty($expectedSnapshotIdentity);

        // Tamper: replace the snapshot's identity marker with an unrelated record
        // so its on-disk identity no longer matches the persisted pre-cutover one.
        $identityService = new DirectoryIdentity(new AtomicFile);
        file_put_contents($identityService->markerPath($snapshotDir), json_encode([
            'operation_id' => 'foreign-op',
            'role' => 'live',
            'build_id' => str_repeat('z', 40),
            'digest' => str_repeat('0', 64),
            'path' => $snapshotDir,
        ]));

        try {
            $service->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $expectedSnapshotIdentity,
            );
            $this->fail('Expected tampered snapshot identity to be rejected before rollback restore.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('identity', $exception->getMessage());
        }

        // Live backend must NOT have been restored from the tampered snapshot:
        // the new (stage) tree is still live, the old live-marker is still gone.
        $this->assertFileExists($this->backend.'/new-marker');
        $this->assertFileDoesNotExist($this->backend.'/live-marker');
        $this->assertDirectoryExists($snapshotDir, 'Tampered snapshot must not be renamed live.');
    }

    public function test_backend_rollback_converges_after_second_rename_crash(): void
    {
        // B/F5: a crash after the second rollback rename (snapshot → live) but
        // before mutable-state restore / completion phase must converge on
        // resume: mutable state restored, caches cleared, completion phase
        // journaled — NOT a hard failure on the missing snapshot.
        $service = BootstrapService::fromConfig();
        $operationId = 'rollback-converge';
        $extracted = $this->extractedTree('converge-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $swap = $service->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);

        $snapshotDir = $swap['snapshot'];
        $expectedSnapshotIdentity = $this->identity($snapshotDir);

        // The new live's mutable state (preserved across rollback) must be
        // reapplied to the restored tree on convergence. Plant a sentinel so
        // RED (no restore) vs GREEN (restore ran) is observable.
        file_put_contents($this->backend.'/.env', 'APP_KEY=new-sentinel');

        // Crash after the second rollback rename, before mutable restore.
        FaultInjection::reset();
        FaultInjection::arm('after_backend_rollback_second_rename');

        $threw = false;
        try {
            $service->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $expectedSnapshotIdentity,
            );
        } catch (ControlPlaneException) {
            $threw = true;
        }
        $this->assertTrue($threw, 'Injected crash must surface as a thrown exception.');

        // Post-crash filesystem state: snapshot moved to live, aside (former
        // new live) present, restored old tree is live, completion NOT journaled.
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertDirectoryDoesNotExist($snapshotDir, 'Snapshot must already be live after the second rename.');
        $this->assertDirectoryExists($this->sandbox.'/backend.bootstrap-aside.'.$operationId, 'Aside (former new live) must exist.');
        $this->assertFileExists($this->backend.'/live-marker', 'Restored pre-cutover tree must be live.');
        $this->assertFileDoesNotExist($this->backend.'/new-marker');
        $this->assertFalse(
            $journal->hasPhase($operationId, JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE),
            'Completion phase must be absent before resume.',
        );

        // Resume: convergence must complete without escalating to recovery.
        FaultInjection::reset();
        $service->rollback(
            $operationId,
            BackendOperationPurpose::CombinedCutover,
            $expectedSnapshotIdentity,
        );

        $this->assertTrue(
            $journal->hasPhase($operationId, JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE),
            'Converged resume must journal the rollback completion phase.',
        );
        // Mutable state restored onto the converged live tree.
        $this->assertFileExists($this->backend.'/.env');
        $this->assertSame('APP_KEY=new-sentinel', file_get_contents($this->backend.'/.env'));
        // Bootstrap cache cleared on the restored tree.
        $this->assertFileDoesNotExist($this->backend.'/bootstrap/cache/packages.php');
    }

    public function test_bootstrap_rollback_repairs_terminal_phase_after_completion_journal_crash(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'bootstrap-rollback-terminal-repair';
        $stageDir = $service->stage(
            $operationId,
            $this->extractedTree('bootstrap-rollback-terminal-extracted'),
            $this->bootstrapManifest(),
        );
        $service->swap($operationId, $stageDir);
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);

        FaultInjection::arm('after_journal:'.JournalPhase::ROLLBACK_MOVED_TO_LIVE);
        try {
            $service->rollback($operationId);
            $this->fail('Expected crash after rollback completion phase append.');
        } catch (ControlPlaneException) {
            // Completion phase is durable, terminal phase is not.
        }

        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::ROLLBACK_MOVED_TO_LIVE));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::ROLLED_BACK));
        $this->assertDirectoryDoesNotExist($this->sandbox.'/backend.pre-bootstrap.'.$operationId);
        FaultInjection::reset();

        $service->rollback($operationId);

        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::ROLLED_BACK));
        $this->assertFileExists($this->backend.'/live-marker');
    }

    public function test_rollback_convergence_identity_mismatch_persists_recovery_evidence(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'rollback-converge-mismatch';
        $extracted = $this->extractedTree('converge-mismatch-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $swap = $service->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);
        $expectedSnapshotIdentity = $this->identity($swap['snapshot']);

        FaultInjection::arm('after_backend_rollback_second_rename');
        try {
            $service->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $expectedSnapshotIdentity,
            );
            $this->fail('Expected the injected post-second-rename crash.');
        } catch (ControlPlaneException) {
            // Expected crash window.
        }

        $identity = new DirectoryIdentity(new AtomicFile);
        $marker = $this->identity($this->backend);
        $marker['build_id'] = str_repeat('f', 40);
        $marker['digest'] = hash('sha256', $marker['operation_id'].'|'.$marker['role'].'|'.$marker['build_id']);
        file_put_contents($identity->markerPath($this->backend), json_encode($marker, JSON_THROW_ON_ERROR));
        FaultInjection::reset();

        try {
            $service->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $expectedSnapshotIdentity,
            );
            $this->fail('Expected rollback convergence identity mismatch to require recovery.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('Rollback convergence live identity', $exception->getMessage());
        }

        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::RECOVERY_REQUIRED));
        $this->assertTrue(
            (new RecoveryMarker(new ControlRoot($this->controlRoot), new AtomicFile))->isRequired($operationId),
        );
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE));
    }

    public function test_public_combined_reconciler_rejects_identity_consistent_topology_without_journal_provenance(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'reconcile-no-provenance';
        $extracted = $this->extractedTree('reconcile-no-provenance-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $identity = new DirectoryIdentity(new AtomicFile);
        $priorIdentity = $identity->captureOrCreate(
            $this->backend,
            DirectoryRole::Live,
            $operationId,
            '1.0.0',
        );
        $stageIdentity = $this->identity($stageDir);
        $snapshotDir = $this->sandbox.'/backend.pre-cutover.'.$operationId;
        $this->assertTrue(rename($this->backend, $snapshotDir));
        $this->assertTrue(rename($stageDir, $this->backend));

        try {
            $service->reconcileCombinedSwap($operationId, $stageDir, $stageIdentity, $priorIdentity);
            $this->fail('Expected public reconciler to reject missing rename provenance.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('journal provenance', $exception->getMessage());
        }

        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
    }

    public function test_public_combined_reconciler_rejects_partial_identity_records(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'reconcile-partial-identities';
        $extracted = $this->extractedTree('reconcile-partial-identities-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $identity = new DirectoryIdentity(new AtomicFile);
        $priorIdentity = $identity->captureOrCreate(
            $this->backend,
            DirectoryRole::Live,
            $operationId,
            '1.0.0',
        );
        $stageIdentity = $this->identity($stageDir);
        unset($stageIdentity['path']);
        $snapshotDir = $this->sandbox.'/backend.pre-cutover.'.$operationId;
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $journal->append($operationId, 'backend_live_moved_to_snapshot');
        $journal->append($operationId, 'before_backend_stage_to_live');
        $this->assertTrue(rename($this->backend, $snapshotDir));
        $this->assertTrue(rename($stageDir, $this->backend));

        try {
            $service->reconcileCombinedSwap($operationId, $stageDir, $stageIdentity, $priorIdentity);
            $this->fail('Expected public reconciler to reject incomplete identity records.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('full identity', $exception->getMessage());
        }

        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
    }

    public function test_public_combined_reconciler_accepts_exact_topology_with_journal_provenance(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'reconcile-with-provenance';
        $extracted = $this->extractedTree('reconcile-with-provenance-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $identity = new DirectoryIdentity(new AtomicFile);
        $priorIdentity = $identity->captureOrCreate(
            $this->backend,
            DirectoryRole::Live,
            $operationId,
            '1.0.0',
        );
        $stageIdentity = $this->identity($stageDir);
        $snapshotDir = $this->sandbox.'/backend.pre-cutover.'.$operationId;
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $journal->append($operationId, 'backend_live_moved_to_snapshot');
        $journal->append($operationId, 'before_backend_stage_to_live');
        $this->assertTrue(rename($this->backend, $snapshotDir));
        $this->assertTrue(rename($stageDir, $this->backend));

        $result = $service->reconcileCombinedSwap($operationId, $stageDir, $stageIdentity, $priorIdentity);

        $this->assertSame($this->backend, $result['live']);
        $this->assertSame($snapshotDir, $result['snapshot']);
        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
    }

    public function test_public_combined_reconciler_rejects_unrelated_fresh_topology_identities_without_mutation(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'reconcile-fresh-wrong-identities';
        $extracted = $this->extractedTree('reconcile-fresh-wrong-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $identity = new DirectoryIdentity(new AtomicFile);
        $priorIdentity = $identity->captureOrCreate(
            $this->backend,
            DirectoryRole::Live,
            $operationId,
            '1.0.0',
        );
        $stageIdentity = $this->identity($stageDir);
        $unrelatedPrior = $priorIdentity;
        $unrelatedPrior['operation_id'] = 'unrelated-prior';
        $unrelatedPrior['digest'] = hash('sha256', 'unrelated-prior|live|'.$unrelatedPrior['build_id']);
        $unrelatedStage = $stageIdentity;
        $unrelatedStage['operation_id'] = 'unrelated-stage';
        $unrelatedStage['digest'] = hash('sha256', 'unrelated-stage|stage|'.$unrelatedStage['build_id']);

        try {
            $service->reconcileCombinedSwap(
                $operationId,
                $stageDir,
                $unrelatedStage,
                $unrelatedPrior,
            );
            $this->fail('Expected unrelated fresh-topology identities to fail closed.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('identity', $exception->getMessage());
        }

        $this->assertDirectoryExists($this->backend);
        $this->assertFileExists($this->backend.'/live-marker');
        $this->assertDirectoryExists($stageDir);
        $this->assertDirectoryDoesNotExist($this->sandbox.'/backend.pre-cutover.'.$operationId);
        $this->assertFalse(
            (new Journal(new ControlRoot($this->controlRoot), new AtomicFile))
                ->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE),
        );
    }

    public function test_public_combined_reconciler_accepts_exact_fresh_topology_identities(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'reconcile-fresh-exact-identities';
        $extracted = $this->extractedTree('reconcile-fresh-exact-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $identity = new DirectoryIdentity(new AtomicFile);
        $priorIdentity = $identity->captureOrCreate(
            $this->backend,
            DirectoryRole::Live,
            $operationId,
            '1.0.0',
        );
        $stageIdentity = $this->identity($stageDir);

        $result = $service->reconcileCombinedSwap(
            $operationId,
            $stageDir,
            $stageIdentity,
            $priorIdentity,
        );

        $this->assertSame($this->backend, $result['live']);
        $this->assertSame($this->sandbox.'/backend.pre-cutover.'.$operationId, $result['snapshot']);
        $this->assertFileExists($this->backend.'/new-marker');
        $this->assertDirectoryDoesNotExist($stageDir);
        $this->assertDirectoryExists($result['snapshot']);
    }

    public function test_bootstrap_terminal_repair_rejects_replaced_live_after_completion_phase(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'bootstrap-terminal-repair-replaced-live';
        $stageDir = $service->stage(
            $operationId,
            $this->extractedTree('bootstrap-terminal-repair-replaced-extracted'),
            $this->bootstrapManifest(),
        );
        $service->swap($operationId, $stageDir);
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);

        FaultInjection::arm('after_journal:'.JournalPhase::ROLLBACK_MOVED_TO_LIVE);
        try {
            $service->rollback($operationId);
            $this->fail('Expected crash after rollback completion phase append.');
        } catch (ControlPlaneException) {
            // Completion phase is durable, terminal phase is not.
        }
        FaultInjection::reset();

        $this->assertTrue(rename($this->backend, $this->backend.'.restored'));
        File::ensureDirectoryExists($this->backend);
        file_put_contents($this->backend.'/attacker-marker', 'replacement');

        try {
            $service->rollback($operationId);
            $this->fail('Expected replaced live to block terminal rollback repair.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('identity', $exception->getMessage());
        }

        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::RECOVERY_REQUIRED));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::ROLLED_BACK));
        $this->assertTrue(
            (new RecoveryMarker(new ControlRoot($this->controlRoot), new AtomicFile))->isRequired($operationId),
        );
    }

    public function test_combined_terminal_repair_rejects_wrong_live_without_shared_terminal(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'combined-terminal-repair-wrong-live';
        $extracted = $this->extractedTree('combined-terminal-repair-wrong-live-extracted');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $swap = $service->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);
        $expectedSnapshotIdentity = $this->identity($swap['snapshot']);
        $service->rollback(
            $operationId,
            BackendOperationPurpose::CombinedCutover,
            $expectedSnapshotIdentity,
        );
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::ROLLED_BACK));

        $this->assertTrue(rename($this->backend, $this->backend.'.restored'));
        File::ensureDirectoryExists($this->backend);
        file_put_contents($this->backend.'/attacker-marker', 'replacement');

        try {
            $service->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $expectedSnapshotIdentity,
            );
            $this->fail('Expected wrong combined live to fail member-completion repair.');
        } catch (ControlPlaneException $exception) {
            $this->assertStringContainsString('identity', $exception->getMessage());
        }

        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::RECOVERY_REQUIRED));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::ROLLED_BACK));
    }

    public function test_swap_crashes_after_backend_stage_to_live_rename(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'swap-crash-after-stage-to-live';
        $extracted = $this->extractedTree('swap-crash-stage-to-live');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );

        FaultInjection::reset();
        FaultInjection::arm('after_backend_stage_to_live_rename');

        $threw = false;
        try {
            $service->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);
        } catch (ControlPlaneException) {
            $threw = true;
        }
        $this->assertTrue($threw, 'Injected crash after stage→live must surface.');

        // Journal must not yet contain STAGE_MOVED_TO_LIVE or BACKEND_MOVED_TO_LIVE.
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
    }

    public function test_rollback_crashes_after_second_rename_post_verify(): void
    {
        $service = BootstrapService::fromConfig();
        $operationId = 'rollback-crash-after-post-verify';
        $extracted = $this->extractedTree('rollback-crash-post-verify');
        $manifest = $this->combinedManifest();
        $manifest['backend']['checksum'] = (new InventoryDigest)->compute(
            $extracted,
            $manifest['backend']['inventory'],
        );
        $stageDir = $service->stage(
            $operationId,
            $extracted,
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $swap = $service->swap($operationId, $stageDir, BackendOperationPurpose::CombinedCutover);
        $expectedSnapshotIdentity = $this->identity($swap['snapshot']);

        FaultInjection::reset();
        FaultInjection::arm('after_rollback_second_rename_post_verify');

        $threw = false;
        try {
            $service->rollback(
                $operationId,
                BackendOperationPurpose::CombinedCutover,
                $expectedSnapshotIdentity,
            );
        } catch (ControlPlaneException) {
            $threw = true;
        }
        $this->assertTrue($threw, 'Injected crash after rollback post-verify must surface.');

        // Journal must not yet contain BACKEND_ROLLBACK_MOVED_TO_LIVE.
        $journal = new Journal(new ControlRoot($this->controlRoot), new AtomicFile);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::BACKEND_ROLLBACK_MOVED_TO_LIVE));
    }

    private function extractedTree(string $name): string
    {
        $path = $this->sandbox.'/'.$name;
        File::ensureDirectoryExists($path.'/storage');
        File::ensureDirectoryExists($path.'/bootstrap/cache');
        File::ensureDirectoryExists($path.'/public');
        file_put_contents($path.'/artisan', 'artisan');
        file_put_contents($path.'/new-marker', 'new-live');
        file_put_contents($path.'/bootstrap/cache/services.php', '<?php');

        return $path;
    }

    /**
     * @return array<string, mixed>
     */
    private function identity(string $path): array
    {
        return (new DirectoryIdentity(new AtomicFile))->identify($path) ?? [];
    }

    /**
     * @return array<string, mixed>
     */
    private function bootstrapManifest(): array
    {
        return [
            'package_kind' => 'backend-bootstrap',
            'bootstrap_protocol' => 1,
            'source_version' => '1.0.0',
            'package_commit' => str_repeat('a', 40),
            'installs_updater_protocol' => 2,
            'file_inventory' => ['artisan', 'composer.json', 'vendor/autoload.php'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function combinedManifest(): array
    {
        return [
            'package_kind' => 'combined',
            'requires_updater_protocol' => 2,
            'frontend' => [
                'commit' => str_repeat('a', 40),
                'checksum' => str_repeat('b', 64),
                'build_id' => 'frontend-build',
                'inventory' => ['package.json'],
            ],
            'backend' => [
                'commit' => str_repeat('c', 40),
                'checksum' => str_repeat('d', 64),
                'source_version' => '2.0.0',
                'migrates' => false,
                'rollback_safe' => true,
                'inventory' => ['artisan'],
            ],
        ];
    }
}
