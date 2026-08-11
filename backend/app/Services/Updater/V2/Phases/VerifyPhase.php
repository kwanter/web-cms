<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\SchemaLifecycle;
use App\Services\Updater\V2\SchemaMigrationState;
use App\Services\Updater\V2\StartVerifier;
use Illuminate\Support\Facades\DB;

/**
 * Phase B-verify: post-swap liveness verification + terminal commit.
 *
 * No lock acquisition, no mutation-window state. Runs under the coordinator's
 * held locks. The ONLY phase-owned mutable state is the transient
 * pendingVerifyFailure buffer, which bridges performVerify() (throws) and
 * flushPendingFailure() within one public verifyStart() operation — it is a
 * failure-channel, not mutation state.
 */
final class VerifyPhase
{
    /** @var array{operation_id: string, is_rollback: bool, message: string}|null */
    private ?array $pendingVerifyFailure = null;

    public function __construct(
        private readonly LayoutMap $layout,
        private readonly Journal $journal,
        private readonly OperationPersistence $persistence,
        private readonly StartVerifier $verifier,
    ) {}

    public function resetPendingFailure(): void
    {
        $this->pendingVerifyFailure = null;
    }

    /**
     * @return array{build_id: string, homepage_ok: bool, asset_ok: bool, route_cache_ok: bool, served_build_verified: bool}
     */
    public function performVerify(int $updateId): array
    {
        $update = $this->persistence->lockRow($updateId);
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

    public function flushPendingFailure(int $updateId): void
    {
        if ($this->pendingVerifyFailure === null) {
            return;
        }
        $pending = $this->pendingVerifyFailure;
        $this->pendingVerifyFailure = null;

        DB::transaction(function () use ($updateId, $pending): void {
            $update = $this->persistence->lockRow($updateId);
            $operationId = $pending['operation_id'];
            if ($pending['is_rollback']) {
                $this->persistence->markRecoveryRow($update, $operationId, 'rollback_verify_failed', $pending['message']);

                return;
            }
            $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_STOP, 'error' => $pending['message']])->save();
        });

        if (! $pending['is_rollback']) {
            $this->persistence->appendRollbackWaitPhase(
                $pending['operation_id'],
                'activation_verify_failed',
                ['error' => $pending['message']],
            );
        }
    }

    public function verifyFrontendWindow(int $updateId, SchemaLifecycle $schema, bool $isRollback): void
    {
        $update = $this->persistence->loadRow($updateId);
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
                $update = $this->persistence->lockRow($updateId);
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

        $update = $this->persistence->loadRow($updateId);
        $manifest = $this->manifest($update);
        try {
            $result = is_array($manifest['verification'] ?? null)
                ? $manifest['verification']
                : $this->verifyCombined($updateId, $isRollback);
        } catch (\Throwable $failure) {
            // E/B1/T3: re-enter maintenance BEFORE the rollback-wait row/journal
            // becomes durable. A crash after persistence therefore cannot leave
            // the failed new code publicly reachable.
            $schema->enterMaintenance($operationId, $state->targetBatch);
            if ($isRollback) {
                DB::transaction(function () use ($updateId, $failure): void {
                    $failureUpdate = $this->persistence->lockRow($updateId);
                    $this->persistence->markRecoveryRow(
                        $failureUpdate,
                        $this->operationId($failureUpdate),
                        'combined_rollback_verify_failed',
                        $failure->getMessage(),
                    );
                });
            } else {
                $failureOperationId = $this->persistence->persistRollbackWaitRow($updateId, $failure->getMessage());
                $this->persistence->appendRollbackWaitPhase($failureOperationId, 'combined_frontend_verify_failed');
                FaultInjection::maybeThrow('after_verify_failure_wait_persisted');
            }

            throw $failure;
        }
        if (! is_array($manifest['verification'] ?? null)) {
            DB::transaction(function () use ($updateId, $result): void {
                $update = $this->persistence->lockRow($updateId);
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
            $this->persistence->writeCombinedReceipt($this->persistence->loadRow($updateId), $state);
        } catch (\Throwable $receiptFailure) {
            $receiptUpdate = $this->persistence->loadRow($updateId);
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
            $update = $this->persistence->lockRow($updateId);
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
        // verifyFrontendWindow — the stale receipt is permanent. The
        // external journal still has the terminal phase; T09 reconstruction
        // cross-checks it, and handleCombinedFailure's verification-passed
        // branch returns silently so the throw does not strand the row.
        $this->persistence->writeCombinedReceipt($this->persistence->loadRow($updateId), $state);
    }

    /**
     * @return array{build_id: string, homepage_ok: bool, asset_ok: bool, route_cache_ok: bool, served_build_verified: bool}
     */
    private function verifyCombined(int $updateId, bool $isRollback): array
    {
        DB::transaction(function () use ($updateId, $isRollback): void {
            $update = $this->persistence->lockRow($updateId);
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

        $update = $this->persistence->loadRow($updateId);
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
            // Persistence belongs to verifyFrontendWindow's outer catch,
            // after it has successfully re-entered maintenance.
            throw $failure instanceof ControlPlaneException
                ? $failure
                : new ControlPlaneException('Start verification failed: '.$failure->getMessage(), 0, $failure);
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

    private function assertNotRecovery(SystemUpdate $update): void
    {
        if ((string) $update->status === LifecycleStatus::CUTOVER_RECOVERY_REQUIRED) {
            throw new ControlPlaneException('Update is in cutover_recovery_required; ordinary retry is refused.');
        }
        $op = $this->operationIdLoose($update);
        if ($op !== null && $this->persistence->isRecoveryMarkerSet($op)) {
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

    private function operationIdLoose(SystemUpdate $update): ?string
    {
        $manifest = $this->manifest($update);
        $id = $manifest['operation_id'] ?? null;

        return is_string($id) && $id !== '' ? $id : null;
    }

    private function operationId(SystemUpdate $update): string
    {
        $id = $this->operationIdLoose($update);
        if ($id === null) {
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
}
