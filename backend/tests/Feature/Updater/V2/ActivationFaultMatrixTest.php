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
 * Activation fault matrix with exact journal phase (no OR), exact live/incoming/
 * holding identities and paths, exact rename count before and after retry, and
 * final-row symmetry repair. Includes before_compensation.
 */
class ActivationFaultMatrixTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    private const STAGE = 'act-stage';

    private const PRIOR = 'live-build-aaa';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('act');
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
        // hooks, status, liveBuild, renames, recovery, exactJournalPhase
        return [
            'before first rename' => [['before_rename:activation_live_to_holding'], LifecycleStatus::AWAITING_FRONTEND_STOP, self::PRIOR, 0, false, JournalPhase::ABORTED_PRE_SWAP],
            'after first rename (reconcile finishes)' => [['after_rename:activation_live_to_holding'], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::STAGE_MOVED_TO_LIVE],
            'before first MOVED journal' => [['before_journal:'.JournalPhase::LIVE_MOVED_TO_ROLLBACK], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::STAGE_MOVED_TO_LIVE],
            'after first MOVED journal' => [['after_journal:'.JournalPhase::LIVE_MOVED_TO_ROLLBACK], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::STAGE_MOVED_TO_LIVE],
            'before second rename (real failure → compensate)' => [['before_rename:activation_incoming_to_live'], LifecycleStatus::AWAITING_FRONTEND_STOP, self::PRIOR, 2, false, JournalPhase::COMPENSATION_SUCCEEDED],
            'before_compensation (hard convergence finishes)' => [['before_rename:activation_incoming_to_live', 'before_compensation'], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::STAGE_MOVED_TO_LIVE],
            'after second rename' => [['after_rename:activation_incoming_to_live'], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::STAGE_MOVED_TO_LIVE],
            'before second MOVED journal' => [['before_journal:'.JournalPhase::STAGE_MOVED_TO_LIVE], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::STAGE_MOVED_TO_LIVE],
            'after second MOVED journal' => [['after_journal:'.JournalPhase::STAGE_MOVED_TO_LIVE], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::STAGE_MOVED_TO_LIVE],
            'before final row' => [['before_final_row:'.LifecycleStatus::AWAITING_FRONTEND_START], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::AWAITING_FRONTEND_START],
            'after final row' => [['after_final_row:'.LifecycleStatus::AWAITING_FRONTEND_START], LifecycleStatus::AWAITING_FRONTEND_START, self::STAGE, 2, false, JournalPhase::AWAITING_FRONTEND_START],
            'after compensation (post-success crash)' => [['before_rename:activation_incoming_to_live', 'after_compensation'], LifecycleStatus::AWAITING_FRONTEND_STOP, self::PRIOR, 2, false, JournalPhase::COMPENSATION_SUCCEEDED],
            'compensation rename failure (recovery)' => [['before_rename:activation_incoming_to_live', 'before_rename:compensation_holding_to_live'], LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, null, 1, true, JournalPhase::RECOVERY_REQUIRED],
        ];
    }

    /**
     * @param  array<int, string>  $hooks
     */
    #[DataProvider('faultPoints')]
    public function test_activation_fault_converges_deterministically(
        array $hooks,
        string $status,
        ?string $liveBuild,
        int $renames,
        bool $recovery,
        string $exactPhase,
    ): void {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact(self::STAGE);
        $staged = $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
        $manifest = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
        $opId = (string) ($manifest['operation_id'] ?? '');
        $this->assertSame(self::STAGE, $staged['build_id']);
        $stageDir = $staged['stage_dir'];
        $rollbackDir = (string) ((is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [])['rollback_dir'] ?? '');

        FaultInjection::reset();
        foreach ($hooks as $hook) {
            FaultInjection::arm($hook);
        }

        $threw = false;
        try {
            $this->makeOps()->activate($update->id);
        } catch (ControlPlaneException) {
            $threw = true;
        }

        $this->assertTrue($threw, 'fault point must surface as a thrown exception');

        $update->refresh();
        $this->assertSame($status, $update->status, 'status mismatch for hooks: '.implode(',', $hooks));

        if ($liveBuild === null) {
            $this->assertFalse(is_dir($this->liveFrontend), 'live must be absent after compensation failure: '.implode(',', $hooks));
        } else {
            $this->assertTrue(is_dir($this->liveFrontend), 'live must exist for: '.implode(',', $hooks));
            $this->assertSame($liveBuild, trim((string) file_get_contents($this->liveFrontend.'/BUILD_ID')), 'live build mismatch for: '.implode(',', $hooks));
        }

        $this->assertSame($renames, FaultInjection::renameCount(), 'rename count mismatch for: '.implode(',', $hooks));

        $recoveryMarker = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertSame($recovery, $recoveryMarker->isRequired($opId), 'recovery marker mismatch for: '.implode(',', $hooks));

        // Exact journal phase — no soft OR.
        $journal = new Journal($this->controlRoot(), new AtomicFile);
        $this->assertTrue($journal->hasPhase($opId, $exactPhase), "exact phase {$exactPhase} missing for: ".implode(',', $hooks));

        // After successful activation path, AWAITING journal must be present (symmetry).
        if ($status === LifecycleStatus::AWAITING_FRONTEND_START) {
            $this->assertTrue($journal->hasPhase($opId, JournalPhase::AWAITING_FRONTEND_START));
            $this->assertTrue($journal->hasPhase($opId, JournalPhase::STAGE_MOVED_TO_LIVE));
        }

        // Same-op idempotent retry: for already-advanced states (AWAITING_FRONTEND_START),
        // retry must not perform another rename. For pre-swap states (AWAITING_FRONTEND_STOP),
        // retry is a legitimate new activation attempt.
        FaultInjection::reset();
        if ($recovery) {
            $this->expectException(ControlPlaneException::class);
            $this->makeOps()->activate($update->id);

            return;
        }
        try {
            $this->makeOps()->activate($update->id);
        } catch (ControlPlaneException) {
            // tolerated for already-advanced states
        }
        $update->refresh();
        $this->assertSame($opId, (string) ((array) $update->getAttribute('manifest'))['operation_id'], 'retry must not mint a new operation');
        if ($status === LifecycleStatus::AWAITING_FRONTEND_START) {
            $this->assertSame(0, FaultInjection::renameCount(), 'retry of already-advanced state must not rename');
            $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
            $journal2 = new Journal($this->controlRoot(), new AtomicFile);
            $this->assertTrue($journal2->hasPhase($opId, JournalPhase::AWAITING_FRONTEND_START), 'retry must repair missing AWAITING journal');
        }
        unset($stageDir, $rollbackDir);
    }

    public function test_happy_path_activation_completes_with_two_renames(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact(self::STAGE);
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();

        FaultInjection::reset();
        $this->makeOps()->activate($update->id);
        $update->refresh();

        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
        $this->assertSame(self::STAGE, trim((string) file_get_contents($this->liveFrontend.'/BUILD_ID')));
        $this->assertSame(2, FaultInjection::renameCount());

        $journal = new Journal($this->controlRoot(), new AtomicFile);
        $manifest = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
        $opId = (string) ($manifest['operation_id'] ?? '');
        $this->assertTrue($journal->hasPhase($opId, JournalPhase::STAGE_MOVED_TO_LIVE));
        $this->assertTrue($journal->hasPhase($opId, JournalPhase::AWAITING_FRONTEND_START));
    }

    public function test_verify_start_fault_before_final_row_completed(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact(self::STAGE);
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();

        FaultInjection::reset();
        $this->makeOps()->activate($update->id);
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);

        FaultInjection::reset();
        FaultInjection::arm('before_final_row:'.LifecycleStatus::COMPLETED);

        $threw = false;
        try {
            $this->makeOps()->verifyStart($update->id);
        } catch (ControlPlaneException) {
            $threw = true;
        }
        $this->assertTrue($threw, 'before_final_row:completed hook must surface as a thrown exception');

        // performVerify runs inside DB::transaction; the status write rolls back.
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
    }

    public function test_verify_start_fault_after_final_row_completed(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact(self::STAGE);
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();

        FaultInjection::reset();
        $this->makeOps()->activate($update->id);
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);

        FaultInjection::reset();
        FaultInjection::arm('after_final_row:'.LifecycleStatus::COMPLETED);

        $threw = false;
        try {
            $this->makeOps()->verifyStart($update->id);
        } catch (ControlPlaneException) {
            $threw = true;
        }
        $this->assertTrue($threw, 'after_final_row:completed hook must surface as a thrown exception');

        // performVerify runs inside DB::transaction; the status write rolls back.
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
    }
}
