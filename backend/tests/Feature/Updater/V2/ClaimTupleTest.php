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
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\TestCase;

/**
 * Exact immutable claim tuple, missing-CLAIMED recovery, artifact-path
 * substitution, and stage reuse revalidation.
 */
class ClaimTupleTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('claim');
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    public function test_empty_checksum_rejects_claim(): void
    {
        $update = $this->makeUpdate(status: LifecycleStatus::STAGING_FRONTEND, checksum: '');
        $update->forceFill(['checksum' => null])->save();
        $artifact = $this->buildArtifact('stage-build-nochecksum');

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('verified artifact checksum');
        $this->makeOps()->stage($update->id, $artifact);
    }

    public function test_claim_commits_claimed_status_and_external_claimed_journal(): void
    {
        $update = $this->makeUpdate();
        $checksum = (string) $update->checksum;
        $artifact = $this->buildArtifact('stage-build-claim', $checksum);

        $result = $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();

        $journal = new Journal($this->controlRoot(), new AtomicFile);
        $this->assertTrue($journal->hasPhase($result['operation_id'], JournalPhase::CLAIMED));
        $this->assertTrue($journal->hasPhase($result['operation_id'], JournalPhase::STAGE_VALIDATED));

        $this->assertSame($result['operation_id'], ((array) $update->getAttribute('manifest'))['operation_id']);
        $this->assertSame($checksum, ((array) $update->getAttribute('manifest'))['artifact_checksum']);
        $this->assertSame('live-build-aaa', ((array) $update->getAttribute('manifest'))['live_build_id_at_stage']);
        $this->assertNotEmpty(((array) $update->getAttribute('manifest'))['manifest_digest']);
        $this->assertIsArray(((array) $update->getAttribute('manifest'))['prior_live_identity']);
        $this->assertSame($artifact, ((array) $update->getAttribute('manifest'))['artifact_path']);
    }

    public function test_row_claimed_without_journal_is_repaired_before_phase_b(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-repair');
        $result = $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $opId = (string) $result['operation_id'];

        // Simulate crash after row CLAIMED but before/without CLAIMED journal:
        // delete the CLAIMED journal entry by wiping the journal dir for that op.
        $journalDir = $this->controlRoot()->operationJournalDir($opId);
        foreach (glob($journalDir.'/*CLAIMED*') ?: [] as $file) {
            // Also match claimed phase files.
        }
        // Wipe all journal entries then re-seed only non-CLAIMED by re-staging resume.
        // Simpler: delete entire journal dir entries containing phase claimed.
        foreach (glob($journalDir.'/*.json') ?: [] as $file) {
            $data = json_decode((string) file_get_contents($file), true);
            if (($data['phase'] ?? '') === JournalPhase::CLAIMED) {
                @unlink($file);
            }
        }

        $journal = new Journal($this->controlRoot(), new AtomicFile);
        $this->assertFalse($journal->hasPhase($opId, JournalPhase::CLAIMED));

        // Force resume from CLAIMED status with existing stage.
        $update->forceFill(['status' => LifecycleStatus::CLAIMED])->save();
        $second = $this->makeOps()->stage($update->id, $artifact);
        $this->assertSame($opId, $second['operation_id']);

        $journal2 = new Journal($this->controlRoot(), new AtomicFile);
        $this->assertTrue($journal2->hasPhase($opId, JournalPhase::CLAIMED), 'missing CLAIMED journal must be repaired before Phase B');
    }

    public function test_artifact_path_substitution_fails_closed(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-path');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();

        $other = $this->buildArtifact('stage-build-other');
        $update->forceFill(['status' => LifecycleStatus::CLAIMED])->save();

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('artifact path');
        $this->makeOps()->stage($update->id, $other);
    }

    public function test_pending_tuple_mutation_fails_closed(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-retry');
        $first = $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();

        $manifest = $update->manifest;
        $manifest['artifact_checksum'] = 'tampered';
        $update->forceFill(['manifest' => $manifest, 'status' => LifecycleStatus::CLAIMED])->save();

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('artifact_checksum');
        $this->makeOps()->stage($update->id, $artifact);

        $update->refresh();
        $this->assertSame($first['operation_id'], ((array) $update->getAttribute('manifest'))['operation_id']);
    }

    public function test_direct_stage_of_legacy_manifest_is_rejected(): void
    {
        $update = $this->makeUpdate([
            // Strip kind/protocol → pure legacy.
        ], status: 'verifying');
        $update->forceFill([
            'manifest' => ['version' => '6.0.0'],
            'checksum' => 'c-legacy',
        ])->save();
        $artifact = $this->buildArtifact('stage-build-legacy');

        $this->expectException(ControlPlaneException::class);
        $this->makeOps()->stage($update->id, $artifact);
    }

    public function test_prior_live_identity_marker_is_created_when_absent(): void
    {
        $identities = new DirectoryIdentity(new AtomicFile);
        $this->assertNull($identities->identify($this->liveFrontend));

        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-prior');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();

        $prior = ((array) $update->getAttribute('manifest'))['prior_live_identity'];
        $this->assertSame('live-build-aaa', $prior['build_id']);
        $this->assertNotEmpty($prior['digest']);

        $live = $identities->identify($this->liveFrontend);
        $this->assertNotNull($live);
        $this->assertSame($prior['digest'], $live['digest']);
    }

    public function test_existing_prior_release_marker_is_captured_not_overwritten(): void
    {
        $identities = new DirectoryIdentity(new AtomicFile);
        $identities->record($this->liveFrontend, DirectoryRole::Live, 'prior-release-op', 'live-build-aaa');
        $existing = $identities->identify($this->liveFrontend);

        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-existing');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();

        $prior = ((array) $update->getAttribute('manifest'))['prior_live_identity'];
        $this->assertSame('prior-release-op', $prior['operation_id']);
        $this->assertSame($existing['digest'], $prior['digest']);

        $after = $identities->identify($this->liveFrontend);
        $this->assertSame($existing['operation_id'], $after['operation_id']);
    }

    public function test_unproven_stage_marker_at_live_is_rejected(): void
    {
        $identities = new DirectoryIdentity(new AtomicFile);
        $identities->record($this->liveFrontend, DirectoryRole::Stage, 'orphan-stage-op', 'live-build-aaa');

        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-orphan');

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('no completed deployment receipt');
        $this->makeOps()->stage($update->id, $artifact);
    }

    public function test_awaiting_start_is_not_a_deployment_receipt_for_stage_at_live(): void
    {
        // Seed a Stage marker and a non-completed "receipt" row — must still reject.
        $identities = new DirectoryIdentity(new AtomicFile);
        $identities->record($this->liveFrontend, DirectoryRole::Stage, 'prior-stage-op', 'live-build-aaa');
        $seed = $identities->identify($this->liveFrontend);

        SystemUpdate::create([
            'version' => '5.0.0',
            'status' => LifecycleStatus::AWAITING_FRONTEND_START,
            'channel' => 'stable',
            'manifest' => [
                'operation_id' => 'prior-stage-op',
                'activated_identity' => $seed,
                'activated_build_id' => 'live-build-aaa',
            ],
            'checksum' => 'c-seed',
            'started_at' => now(),
        ]);

        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-awaiting-receipt');

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('no completed deployment receipt');
        $this->makeOps()->stage($update->id, $artifact);
    }

    public function test_matching_validated_stage_is_reused_not_deleted(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-reuse');
        $first = $this->makeOps()->stage($update->id, $artifact);
        $markerFile = $first['stage_dir'].'/keep-marker.txt';
        file_put_contents($markerFile, 'persist');

        $update->forceFill(['status' => LifecycleStatus::CLAIMED])->save();
        $second = $this->makeOps()->stage($update->id, $artifact);

        $this->assertSame($first['operation_id'], $second['operation_id']);
        $this->assertSame($first['stage_dir'], $second['stage_dir']);
        $this->assertFileExists($markerFile);
        $this->assertSame('persist', file_get_contents($markerFile));
    }

    public function test_incomplete_validated_stage_forces_rebuild(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-incomplete');
        $first = $this->makeOps()->stage($update->id, $artifact);

        @unlink($first['stage_dir'].'/package.json');
        $update->forceFill(['status' => LifecycleStatus::CLAIMED])->save();

        $second = $this->makeOps()->stage($update->id, $artifact);
        $this->assertSame($first['operation_id'], $second['operation_id']);
        $this->assertFileExists($second['stage_dir'].'/package.json');
    }

    public function test_claim_survives_phase_b_fault_and_reuses_operation(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-fault');
        FaultInjection::arm('before_rename:stage_extract_to_stage');

        try {
            $this->makeOps()->stage($update->id, $artifact);
            $this->fail('expected injected fault');
        } catch (ControlPlaneException $e) {
            $this->assertStringContainsString('Injected fault', $e->getMessage());
        }

        $update->refresh();
        $this->assertContains($update->status, [
            LifecycleStatus::CLAIM_PENDING_IDENTITY,
            LifecycleStatus::CLAIMED,
            LifecycleStatus::STAGING_BACKEND,
            LifecycleStatus::STAGING_FRONTEND,
        ]);
        $this->assertNotSame(LifecycleStatus::FAILED, $update->status);
        $manifest = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
        $opId = (string) ($manifest['operation_id'] ?? '');

        FaultInjection::reset();
        $result = $this->makeOps()->stage($update->id, $artifact);
        $this->assertSame($opId, $result['operation_id']);
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_CUTOVER_NONCE, $update->status);
    }
}
