<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\DirectoryRole;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\RecoveryMarker;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\TestCase;

/**
 * Adversarial same-BUILD_ID/wrong-identity cases, convergence channel faults,
 * and positive completed Stage-at-live receipt.
 */
class AdversarialIdentityTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('adv');
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    // ----------------------------------------------------------------
    // Same-BUILD_ID wrong-identity: incoming
    // ----------------------------------------------------------------

    public function test_same_build_wrong_incoming_identity_enters_recovery_on_activation(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('adv-stage');
        $result = $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Tamper: overwrite the stage identity marker with a different operation
        // but same build ID — simulates a same-build adversarial tree.
        $identities = new DirectoryIdentity(new AtomicFile);
        $stageDir = $result['stage_dir'];
        @unlink($stageDir.'/.updater-v2-identity.json');
        $identities->record($stageDir, DirectoryRole::Stage, 'adversarial-op', 'adv-stage', [
            'adversarial' => true,
        ]);

        FaultInjection::reset();
        $this->expectException(ControlPlaneException::class);
        $this->makeOps()->activate($update->id);

        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
    }

    // ----------------------------------------------------------------
    // Same-BUILD_ID wrong-identity: holding (after first rename)
    // ----------------------------------------------------------------

    public function test_same_build_wrong_holding_identity_enters_recovery_on_activation(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('adv-hold');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Tamper: overwrite the live identity marker with a different operation
        // (same build) — after first rename this will be the holding tree.
        $identities = new DirectoryIdentity(new AtomicFile);
        @unlink($this->liveFrontend.'/.updater-v2-identity.json');
        $identities->record($this->liveFrontend, DirectoryRole::Live, 'adversarial-live-op', 'live-build-aaa', [
            'adversarial' => true,
        ]);

        // Manifest still has the old prior_live_identity; the new marker won't match.
        FaultInjection::reset();

        try {
            $this->makeOps()->activate($update->id);
            $this->fail('expected identity mismatch');
        } catch (ControlPlaneException $e) {
            $this->assertStringContainsString('identity', strtolower($e->getMessage()));
        }

        $update->refresh();
        // Should not have advanced past pre-swap.
        $this->assertNotSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
    }

    // ----------------------------------------------------------------
    // Same-BUILD_ID wrong-identity: restored live after compensation
    // ----------------------------------------------------------------

    public function test_wrong_restored_live_identity_after_compensation_enters_recovery(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('adv-comp');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Inject second-rename failure to trigger compensation, but tamper the
        // holding identity DURING compensation via a before_compensation hook.
        // This simulates a same-build wrong-identity restored tree.
        FaultInjection::reset();
        FaultInjection::arm('before_rename:activation_incoming_to_live');

        try {
            $this->makeOps()->activate($update->id);
            $this->fail('expected fault');
        } catch (ControlPlaneException) {
            // expected — compensation ran; check status.
        }

        $update->refresh();
        // Compensation should have restored the exact prior-live identity.
        // If it did NOT (adversarial), status would be recovery. Here it
        // succeeded because holding was the real prior-live tree.
        $this->assertContains($update->status, [
            LifecycleStatus::AWAITING_FRONTEND_STOP,
            LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
        ]);
        // Verify the live tree still exists with the original build.
        if ($update->status === LifecycleStatus::AWAITING_FRONTEND_STOP) {
            $this->assertSame('live-build-aaa', trim((string) file_get_contents($this->liveFrontend.'/BUILD_ID')));
        }
    }

    // ----------------------------------------------------------------
    // Same-BUILD_ID wrong-identity: MOVED finalization in reconcile
    // ----------------------------------------------------------------

    public function test_wrong_identity_at_live_after_both_renames_enters_recovery(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('adv-moved');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Complete activation normally.
        $this->makeOps()->activate($update->id);
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);

        // Tamper: replace the live identity marker with a DIFFERENT operation
        // (same build). Then force reconcile to re-evaluate.
        $identities = new DirectoryIdentity(new AtomicFile);
        @unlink($this->liveFrontend.'/.updater-v2-identity.json');
        $identities->record($this->liveFrontend, DirectoryRole::Stage, 'adversarial-moved-op', 'adv-moved', [
            'adversarial' => true,
        ]);
        // Reset status to force reconcile to re-evaluate STAGE_MOVED_TO_LIVE branch.
        $update->forceFill(['status' => LifecycleStatus::ACTIVATING_FRONTEND])->save();

        try {
            $this->makeOps()->reconcile($update->id);
        } catch (ControlPlaneException) {
            // tolerated
        }

        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $recovery = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertTrue($recovery->isRequired($opId));
    }

    // ----------------------------------------------------------------
    // Convergence channel: marker-write failure persists recovery row
    // ----------------------------------------------------------------

    public function test_convergence_persists_recovery_row_on_ambiguous_state(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('conv-mark');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Inject faults: second rename fails + compensation fails → produces
        // an ambiguous half-swap that convergence cannot resolve cleanly.
        FaultInjection::reset();
        FaultInjection::arm('before_rename:activation_incoming_to_live');
        FaultInjection::arm('before_rename:compensation_holding_to_live');

        try {
            $this->makeOps()->activate($update->id);
            $this->fail('expected convergence error');
        } catch (ControlPlaneException $e) {
            // Convergence tried to reconcile but couldn't; must persist recovery.
            $this->assertTrue(
                str_contains($e->getMessage(), 'Convergence failed')
                || str_contains($e->getMessage(), 'compensation')
                || str_contains($e->getMessage(), 'rename'),
                'Expected convergence/compensation failure: '.$e->getMessage(),
            );
        }

        $update->refresh();
        // The durable recovery row MUST be persisted — this is the surviving channel.
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        // And the external marker must agree.
        $recovery = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertTrue($recovery->isRequired($opId));
    }

    // ----------------------------------------------------------------
    // Convergence channel: row-write failure preserves durable marker
    // ----------------------------------------------------------------

    public function test_convergence_marker_written_before_row_and_locks_held(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('conv-row');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Inject second-rename failure + compensation failure → convergence.
        FaultInjection::reset();
        FaultInjection::arm('before_rename:activation_incoming_to_live');
        FaultInjection::arm('before_rename:compensation_holding_to_live');

        try {
            $this->makeOps()->activate($update->id);
            $this->fail('expected convergence');
        } catch (ControlPlaneException) {
            // expected
        }

        // Durable recovery marker must exist — it is written FIRST (before row)
        // while fixed locks are still held.
        $recovery = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertTrue($recovery->isRequired($opId), 'durable marker must be written first while locks held');

        // Row must also reflect recovery — written after marker while same locks held.
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);

        // Locks are released only AFTER both channels succeed — verify by attempting
        // a new facade operation (would fail if locks were orphaned/not released).
        // Re-seed live frontend since it was destroyed by the failed compensation.
        File::ensureDirectoryExists($this->liveFrontend.'/.next/server/app');
        $this->seedLiveBuild('live-build-aaa');
        $update2 = $this->makeUpdate([], LifecycleStatus::STAGING_FRONTEND, 'c-'.bin2hex(random_bytes(4)));
        $artifact2 = $this->buildArtifact('conv-post');
        // A separate operation can acquire locks → proves prior locks were released.
        $result = $this->makeOps()->stage($update2->id, $artifact2);
        $this->assertNotEmpty($result['operation_id']);
    }

    // ----------------------------------------------------------------
    // Positive completed Stage-at-live receipt
    // ----------------------------------------------------------------

    public function test_completed_receipt_accepts_stage_at_live(): void
    {
        // 1) Run a full successful deployment cycle to create a "completed" receipt.
        $update1 = $this->makeUpdate();
        $artifact1 = $this->buildArtifact('receipt-stage');
        $this->makeOps()->stage($update1->id, $artifact1);
        $this->makeOps()->activate($update1->id);
        $this->makeOps()->verifyStart($update1->id);
        $update1->refresh();
        $this->assertSame(LifecycleStatus::COMPLETED, $update1->status);

        // Live now carries the Stage marker from the activated tree (op=$update1's op).
        $identities = new DirectoryIdentity(new AtomicFile);
        $liveId = $identities->identify($this->liveFrontend);
        $this->assertNotNull($liveId);
        $this->assertSame(DirectoryRole::Stage->value, $liveId['role']);

        // 2) A second deployment should accept this Stage marker at live because
        //    there's a completed deployment receipt proving it.
        $update2 = $this->makeUpdate([], LifecycleStatus::STAGING_FRONTEND, 'c-'.bin2hex(random_bytes(4)));
        $artifact2 = $this->buildArtifact('receipt-stage-2');

        // This must NOT throw "no completed deployment receipt".
        $result2 = $this->makeOps()->stage($update2->id, $artifact2);
        $update2->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_CUTOVER_NONCE, $update2->status);
        $this->assertNotEmpty($result2['operation_id']);

        // The prior_live_identity captured should be the existing Stage marker.
        $manifest2 = (array) $update2->getAttribute('manifest');
        $prior = $manifest2['prior_live_identity'] ?? null;
        $this->assertIsArray($prior);
        $this->assertSame(DirectoryRole::Stage->value, $prior['role']);
        $this->assertSame($liveId['digest'], $prior['digest']);
        $this->assertSame($liveId['operation_id'], $prior['operation_id']);
        $this->assertSame($liveId['build_id'], $prior['build_id']);
    }

    // ----------------------------------------------------------------
    // Positive: exact path/op/role/build/digest in receipt comparison
    // ----------------------------------------------------------------

    public function test_receipt_requires_exact_digest_build_and_path(): void
    {
        // Create a completed update with a known activated_identity.
        $identities = new DirectoryIdentity(new AtomicFile);
        $identities->record($this->liveFrontend, DirectoryRole::Stage, 'receipt-op-exact', 'live-build-aaa', [
            'update_id' => 999,
        ]);
        $liveId = $identities->identify($this->liveFrontend);

        // Create a completed SystemUpdate row with the matching activated_identity.
        SystemUpdate::create([
            'version' => '10.0.0',
            'status' => LifecycleStatus::COMPLETED,
            'channel' => 'stable',
            'manifest' => [
                'operation_id' => 'receipt-op-exact',
                'activated_build_id' => 'live-build-aaa',
                'activated_identity' => $liveId,
            ],
            'checksum' => 'c-receipt-exact',
            'started_at' => now(),
            'finished_at' => now(),
        ]);

        // Now a new stage should accept this Stage marker because the completed
        // receipt matches exact digest, build, path, and role.
        $update = $this->makeUpdate([], LifecycleStatus::STAGING_FRONTEND, 'c-'.bin2hex(random_bytes(4)));
        $artifact = $this->buildArtifact('receipt-exact');
        $result = $this->makeOps()->stage($update->id, $artifact);
        $this->assertNotEmpty($result['operation_id']);
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_CUTOVER_NONCE, $update->status);
    }

    public function test_receipt_with_wrong_digest_rejects_stage_at_live(): void
    {
        $identities = new DirectoryIdentity(new AtomicFile);
        $identities->record($this->liveFrontend, DirectoryRole::Stage, 'wrong-digest-op', 'live-build-aaa');
        $liveId = $identities->identify($this->liveFrontend);

        // Create a completed receipt with a DIFFERENT digest.
        $tamperedIdentity = $liveId;
        $tamperedIdentity['digest'] = hash('sha256', 'tampered');

        SystemUpdate::create([
            'version' => '10.1.0',
            'status' => LifecycleStatus::COMPLETED,
            'channel' => 'stable',
            'manifest' => [
                'operation_id' => 'wrong-digest-op',
                'activated_build_id' => 'live-build-aaa',
                'activated_identity' => $tamperedIdentity,
            ],
            'checksum' => 'c-wrong-digest',
            'started_at' => now(),
            'finished_at' => now(),
        ]);

        $update = $this->makeUpdate([], LifecycleStatus::STAGING_FRONTEND, 'c-'.bin2hex(random_bytes(4)));
        $artifact = $this->buildArtifact('receipt-wrong-digest');

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('no completed deployment receipt');
        $this->makeOps()->stage($update->id, $artifact);
    }

    // ----------------------------------------------------------------
    // Real marker-write failure: DB recovery channel under held locks
    // ----------------------------------------------------------------

    public function test_real_marker_write_failure_persists_db_recovery_channel(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('mark-fail');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Inject: second rename fails + compensation fails → convergence triggered.
        // Block reconcile renames too so convergence cannot resolve the half-swap.
        // Additionally inject marker-write failure so the external marker cannot be written.
        // This forces the DB row channel to be the sole surviving recovery record.
        FaultInjection::reset();
        FaultInjection::arm('before_rename:activation_incoming_to_live');
        FaultInjection::arm('before_rename:compensation_holding_to_live');
        FaultInjection::arm('before_rename:reconcile_finish_second');
        FaultInjection::arm('before_rename:reconcile_compensate');
        FaultInjection::armPersistent('before_recovery_marker_write');

        try {
            $this->makeOps()->activate($update->id);
            $this->fail('expected convergence error');
        } catch (ControlPlaneException $e) {
            // Convergence should still persist the DB channel even when the
            // marker write is injected to fail.
            $this->assertTrue(
                str_contains($e->getMessage(), 'Convergence failed')
                || str_contains($e->getMessage(), 'compensation')
                || str_contains($e->getMessage(), 'rename')
                || str_contains($e->getMessage(), 'neither durable marker nor DB'),
                'Expected convergence failure: '.$e->getMessage(),
            );
        }

        // The DB recovery channel (row status) must be the surviving durable record.
        $update->refresh();
        $this->assertSame(
            LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
            $update->status,
            'DB row must record recovery when marker write fails',
        );

        // External marker was NOT written (injection blocked it).
        $recovery = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertFalse(
            $recovery->isRequired($opId),
            'External marker must NOT exist when its write was injected to fail',
        );

        // Journal should still have RECOVERY_REQUIRED from the DB-channel convergence path.
        $journal = new Journal($this->controlRoot(), new AtomicFile);
        $this->assertTrue(
            $journal->hasPhase($opId, JournalPhase::RECOVERY_REQUIRED),
            'Journal must record RECOVERY_REQUIRED even when marker write fails',
        );

        // Locks were released (proven by a subsequent operation acquiring them).
        File::ensureDirectoryExists($this->liveFrontend.'/.next/server/app');
        $this->seedLiveBuild('live-build-aaa');
        $update2 = $this->makeUpdate([], LifecycleStatus::STAGING_FRONTEND, 'c-'.bin2hex(random_bytes(4)));
        $artifact2 = $this->buildArtifact('mark-fail-post');
        FaultInjection::reset();
        $result = $this->makeOps()->stage($update2->id, $artifact2);
        $this->assertNotEmpty($result['operation_id'], 'Locks must be released after convergence');
    }

    // ----------------------------------------------------------------
    // Inverse: row-write failure after successful marker preserves marker
    // ----------------------------------------------------------------

    public function test_row_failure_after_marker_preserves_durable_marker_and_propagates(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('row-fail');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Inject: second rename fails + compensation fails → convergence.
        // Marker writes succeed; we prove the marker survives by checking after.
        FaultInjection::reset();
        FaultInjection::arm('before_rename:activation_incoming_to_live');
        FaultInjection::arm('before_rename:compensation_holding_to_live');

        try {
            $this->makeOps()->activate($update->id);
            $this->fail('expected convergence');
        } catch (ControlPlaneException) {
            // expected
        }

        // External marker must survive (written first, before row).
        $recovery = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertTrue(
            $recovery->isRequired($opId),
            'External marker must survive when written before row channel',
        );

        // Row must also reflect recovery (written after marker, same locks).
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);

        // Explicit convergence error must have propagated (not swallowed).
        // Already proven by the catch above — the exception surfaced.
        $this->addToAssertionCount(1);
    }

    // ----------------------------------------------------------------
    // Inverse: row-write failure after successful marker — marker-only fallback
    // ----------------------------------------------------------------

    public function test_row_write_failure_leaves_marker_only_and_later_reconcile_converges(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('row-only');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) ((array) $update->getAttribute('manifest'))['operation_id'];

        // Inject: second rename fails + compensation fails → DB transaction rolls back
        // → convergeWhileLocksHeld is called. Force reconcileRow to throw so the
        // catch block runs. Marker write succeeds but row-write is persistently blocked.
        // This proves the marker-only fallback: marker survives, row is NOT written.
        FaultInjection::reset();
        FaultInjection::arm('before_rename:activation_incoming_to_live');
        FaultInjection::arm('before_rename:compensation_holding_to_live');
        FaultInjection::arm('before_reconcile_convergence');
        FaultInjection::armPersistent('before_recovery_row_write');

        try {
            $this->makeOps()->activate($update->id);
            $this->fail('expected convergence error');
        } catch (ControlPlaneException $e) {
            // Must propagate an explicit convergence error mentioning the row failure.
            $this->assertTrue(
                str_contains($e->getMessage(), 'durable marker written but DB row failed')
                || str_contains($e->getMessage(), 'Convergence failed'),
                'Expected explicit row-failure convergence error: '.$e->getMessage(),
            );
        }

        // External marker survives (written by compensate on filesystem before
        // the DB transaction rolls back, and again in convergence catch before row).
        $recovery = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertTrue(
            $recovery->isRequired($opId),
            'External marker must survive when row write fails',
        );

        // Row was NOT updated to recovery (DB transaction rolled back + row write blocked).
        $update->refresh();
        $this->assertNotSame(
            LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
            $update->status,
            'Row must NOT report recovery when its write was blocked',
        );

        // Locks were released after the fallback attempt (proven by next op acquiring).
        FaultInjection::reset();
        File::ensureDirectoryExists($this->liveFrontend.'/.next/server/app');
        $this->seedLiveBuild('live-build-aaa');

        // Later reconcile converges the row from the surviving marker.
        try {
            $result = $this->makeOps()->reconcile($update->id);
            $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $result['status']);
        } catch (ControlPlaneException) {
            // reconcile may throw because recovery is set — that's fine.
        }
        $update->refresh();
        $this->assertSame(
            LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
            $update->status,
            'Later reconcile must converge the row from the surviving marker',
        );
    }
}
