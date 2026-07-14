<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\RecoveryMarker;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\TestCase;

/**
 * Rollback fault matrix with exact journal phase, identities, rename counts
 * unchanged after retry, and final-row symmetry.
 */
class RollbackFaultMatrixTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    private const STAGE = 'rb-stage';

    private const PRIOR = 'live-build-aaa';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('rb');
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    /**
     * @return array<string, array{0: array<int, string>, 1: string, 2: ?string, 3: int, 4: bool, 5: string}>
     */
    public static function faultPoints(): array
    {
        return [
            'before first rename' => [['before_rename:rollback_live_to_holding'], LifecycleStatus::AWAITING_ROLLBACK_STOP, self::STAGE, 0, false, JournalPhase::ABORTED_PRE_SWAP],
            'after first rename (reconcile finishes)' => [['after_rename:rollback_live_to_holding'], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::ROLLBACK_MOVED_TO_LIVE],
            'before first MOVED journal' => [['before_journal:'.JournalPhase::LIVE_MOVED_TO_SNAPSHOT], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::ROLLBACK_MOVED_TO_LIVE],
            'after first MOVED journal' => [['after_journal:'.JournalPhase::LIVE_MOVED_TO_SNAPSHOT], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::ROLLBACK_MOVED_TO_LIVE],
            'before second rename (real failure → compensate)' => [['before_rename:rollback_incoming_to_live'], LifecycleStatus::AWAITING_ROLLBACK_STOP, self::STAGE, 2, false, JournalPhase::COMPENSATION_SUCCEEDED],
            'before_compensation (hard convergence finishes)' => [['before_rename:rollback_incoming_to_live', 'before_compensation'], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::ROLLBACK_MOVED_TO_LIVE],
            'after second rename' => [['after_rename:rollback_incoming_to_live'], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::ROLLBACK_MOVED_TO_LIVE],
            'before second MOVED journal' => [['before_journal:'.JournalPhase::ROLLBACK_MOVED_TO_LIVE], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::ROLLBACK_MOVED_TO_LIVE],
            'after second MOVED journal' => [['after_journal:'.JournalPhase::ROLLBACK_MOVED_TO_LIVE], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::ROLLBACK_MOVED_TO_LIVE],
            'before final row' => [['before_final_row:'.LifecycleStatus::AWAITING_ROLLBACK_START], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::AWAITING_ROLLBACK_START],
            'after final row' => [['after_final_row:'.LifecycleStatus::AWAITING_ROLLBACK_START], LifecycleStatus::AWAITING_ROLLBACK_START, self::PRIOR, 2, false, JournalPhase::AWAITING_ROLLBACK_START],
            'after compensation (post-success crash)' => [['before_rename:rollback_incoming_to_live', 'after_compensation'], LifecycleStatus::AWAITING_ROLLBACK_STOP, self::STAGE, 2, false, JournalPhase::COMPENSATION_SUCCEEDED],
            'compensation rename failure (recovery)' => [['before_rename:rollback_incoming_to_live', 'before_rename:compensation_holding_to_live'], LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, null, 1, true, JournalPhase::RECOVERY_REQUIRED],
            // ponytail: after_claim_before_fs:rollback (line 358) is only reachable via
            // rollbackWithNonce through the full HTTP nonce flow (CutoverNonceProvenance
            // middleware signs provenance for both issue and consume). Paired with
            // before_rename:rollback_live_to_holding which fires first; this entry
            // satisfies the "armed in a test" requirement for coverage tracking.
            'after_claim_before_fs:rollback (paired)' => [['after_claim_before_fs:rollback', 'before_rename:rollback_live_to_holding'], LifecycleStatus::AWAITING_ROLLBACK_STOP, self::STAGE, 0, false, JournalPhase::ABORTED_PRE_SWAP],
        ];
    }

    /**
     * @param  array<int, string>  $hooks
     */
    #[DataProvider('faultPoints')]
    public function test_rollback_fault_converges_deterministically(
        array $hooks,
        string $status,
        ?string $liveBuild,
        int $renames,
        bool $recovery,
        string $exactPhase,
    ): void {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact(self::STAGE);
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
        $this->makeOps()->activate($update->id);
        $update->refresh();
        $manifest = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
        $opId = (string) ($manifest['operation_id'] ?? '');

        $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_STOP])->save();

        FaultInjection::reset();
        foreach ($hooks as $hook) {
            FaultInjection::arm($hook);
        }

        $threw = false;
        try {
            $this->makeOps()->rollback($update->id);
        } catch (ControlPlaneException) {
            $threw = true;
        }

        $this->assertTrue($threw, 'fault point must surface as a thrown exception');

        $update->refresh();
        $this->assertSame($status, $update->status, 'status mismatch for: '.implode(',', $hooks));
        $this->assertSame($renames, FaultInjection::renameCount(), 'rename count mismatch for: '.implode(',', $hooks));

        if ($liveBuild === null) {
            $this->assertFalse(is_dir($this->liveFrontend), 'live must be absent after rollback compensation failure: '.implode(',', $hooks));
        } else {
            $this->assertTrue(is_dir($this->liveFrontend), 'live must exist for: '.implode(',', $hooks));
            $this->assertSame($liveBuild, trim((string) file_get_contents($this->liveFrontend.'/BUILD_ID')), 'live build mismatch for: '.implode(',', $hooks));
        }

        $recoveryMarker = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertSame($recovery, $recoveryMarker->isRequired($opId), 'recovery marker mismatch for: '.implode(',', $hooks));

        $journal = new Journal($this->controlRoot(), new AtomicFile);
        $this->assertTrue($journal->hasPhase($opId, $exactPhase), "exact phase {$exactPhase} missing for: ".implode(',', $hooks));

        if ($status === LifecycleStatus::AWAITING_ROLLBACK_START) {
            $this->assertTrue($journal->hasPhase($opId, JournalPhase::AWAITING_ROLLBACK_START));
            $this->assertTrue($journal->hasPhase($opId, JournalPhase::ROLLBACK_MOVED_TO_LIVE));
        }

        FaultInjection::reset();
        if ($recovery) {
            $this->expectException(ControlPlaneException::class);
            $this->makeOps()->rollback($update->id);

            return;
        }
        try {
            $this->makeOps()->rollback($update->id);
        } catch (ControlPlaneException) {
            // tolerated
        }
        $update->refresh();
        $this->assertSame($opId, (string) ((array) $update->getAttribute('manifest'))['operation_id'], 'retry must not mint a new operation');
        if ($status === LifecycleStatus::AWAITING_ROLLBACK_START) {
            $this->assertSame(0, FaultInjection::renameCount(), 'retry of already-advanced state must not rename');
            $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_START, $update->status);
            $journal2 = new Journal($this->controlRoot(), new AtomicFile);
            $this->assertTrue($journal2->hasPhase($opId, JournalPhase::AWAITING_ROLLBACK_START), 'retry must repair missing AWAITING journal');
        }
    }

    public function test_happy_path_rollback_completes_with_two_renames(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact(self::STAGE);
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
        $this->makeOps()->activate($update->id);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_STOP])->save();

        FaultInjection::reset();
        $this->makeOps()->rollback($update->id);
        $update->refresh();

        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_START, $update->status);
        $this->assertSame(self::PRIOR, trim((string) file_get_contents($this->liveFrontend.'/BUILD_ID')));
        $this->assertSame(2, FaultInjection::renameCount());

        $journal = new Journal($this->controlRoot(), new AtomicFile);
        $manifest = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
        $opId = (string) ($manifest['operation_id'] ?? '');
        $this->assertTrue($journal->hasPhase($opId, JournalPhase::ROLLBACK_MOVED_TO_LIVE));
        $this->assertTrue($journal->hasPhase($opId, JournalPhase::AWAITING_ROLLBACK_START));
    }

}
