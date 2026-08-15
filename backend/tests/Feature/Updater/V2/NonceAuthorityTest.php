<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Http\Middleware\CutoverNonceProvenance;
use App\Models\SystemUpdate;
use App\Models\User;
use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\BackendOperationPurpose;
use App\Services\Updater\V2\BackendStagingPlan;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\DirectoryRole;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\NonceAuthority;
use App\Services\Updater\V2\RecoveryMarker;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\Feature\Updater\V2\Concerns\InteractsWithBrowserSession;
use Tests\TestCase;

/**
 * T07 NonceAuthority: request-bound issuance, reissue, submission, rate limits,
 * binding validation, session HMAC, expiry, generation semantics, facade
 * integration, and crash resilience. All calls derive operator/session from the
 * authenticated Filament HTTP request context via real POST routes.
 */
class NonceAuthorityTest extends TestCase
{
    use HasV2FrontendSandbox, InteractsWithBrowserSession, RefreshDatabase;

    private User $operator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('nonce');
        $this->operator = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);
        // Configure dedicated HMAC key (no APP_KEY fallback).
        config(['updater.v2.nonce.session_hmac_key' => bin2hex(random_bytes(32))]);
        config(['updater.v2.nonce.cache_store' => 'array']);
        config(['updater.v2.nonce.require_in_testing' => false]);
        $this->registerCutoverConsumeTestRoute();
        $this->bootBrowserSession();
        $this->loginAsBrowser($this->operator);
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    // ---------------------------------------------------------------- issuance

    public function test_issue_returns_128_bit_base32_nonce_revealed_once(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $result = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);

        $this->assertArrayHasKey('plaintext', $result);
        $this->assertSame(26, strlen($result['plaintext']));
        $this->assertMatchesRegularExpression('/^[A-Z2-7]{26}$/', $result['plaintext']);
        $this->assertNotEmpty($result['operation_id']);
        $this->assertNotEmpty($result['attestation_id']);
        $this->assertSame('activate', $result['action']);
        $this->assertSame(1, $result['generation']);
        $this->assertNotEmpty($result['expires_at']);
        $this->assertStringContainsString('NODE STOPPED ACTIVATE', $result['phrase_prefix']);

        // Plaintext is NOT in the manifest (only digest persisted).
        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $nonce = $manifest[NonceAuthority::MANIFEST_KEY]['activate'] ?? null;
        $this->assertIsArray($nonce);
        $this->assertArrayNotHasKey('plaintext', $nonce);
        $this->assertNotEmpty($nonce['digest']);
        $this->assertSame(hash('sha256', $result['plaintext']), $nonce['digest']);

        // Operation ID is the existing T06 operation, not a new UUID.
        $this->assertSame($manifest['operation_id'], $result['operation_id']);
    }

    public function test_reissue_invalidates_prior_generation_monotonically(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $first = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $second = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);

        $this->assertSame(2, $second['generation']);
        $this->assertNotSame($first['plaintext'], $second['plaintext']);

        // Old nonce is rejected.
        $phrase = $first['phrase_prefix'].' '.$first['plaintext'];
        try {
            $this->activateViaRoute($update->id, $phrase);
            $this->fail('expected old nonce to be rejected');
        } catch (ControlPlaneException $e) {
            $this->assertTrue(
                str_contains($e->getMessage(), 'nonce mismatch')
                || str_contains($e->getMessage(), 'No live'),
            );
        }
    }

    public function test_concurrent_tabs_cannot_retain_parallel_challenges(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $tab1 = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $tab2 = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);

        // tab1 invalidated.
        $phrase1 = $tab1['phrase_prefix'].' '.$tab1['plaintext'];
        try {
            $this->activateViaRoute($update->id, $phrase1);
            $this->fail('expected old tab nonce rejected');
        } catch (ControlPlaneException) {
            // expected
        }

        // tab2 is the only valid one.
        $phrase2 = $tab2['phrase_prefix'].' '.$tab2['plaintext'];
        $result = $this->activateViaRoute($update->id, $phrase2);
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $result['status']);
    }

    public function test_issue_cutover_binds_both_members_and_full_backend_checksum(): void
    {
        $update = $this->cutoverUpdate();

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);

        $this->assertSame('cutover', $issued['action']);
        $this->assertSame(
            'NODE UP CUTOVER 6.0.0 frontend-cutover '.str_repeat('c', 12),
            $issued['phrase_prefix'],
        );

        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $bindings = $manifest[NonceAuthority::MANIFEST_KEY]['cutover']['bindings'];
        $this->assertSame('frontend-cutover', $bindings['frontend_build_id']);
        $this->assertSame(str_repeat('b', 40), $bindings['backend_build_id']);
        $this->assertSame(str_repeat('c', 64), $bindings['backend_checksum']);

        $stagingPlan = BackendStagingPlan::fromManifest(
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
        $this->assertSame($bindings['backend_build_id'], $stagingPlan->buildId);
        $this->assertSame($bindings['backend_checksum'], $stagingPlan->identityExtra['backend_checksum']);
        $this->assertNotSame($stagingPlan->buildId, $stagingPlan->identityExtra['backend_checksum']);
    }

    // ---------------------------------------------------------------- submission

    public function test_resume_rejects_altered_human_readable_cutover_bindings(): void
    {
        // G: Same nonce is not sufficient. Resume must validate the displayed
        // target version, frontend build, and checksum short against the
        // consumed challenge/claim bindings.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $altered = preg_replace(
            '/^NODE UP CUTOVER \S+ \S+ [a-f0-9]{12}/i',
            'NODE UP CUTOVER 99.99.99 forged-build deadbeefcafe',
            $phrase,
        );
        $this->assertIsString($altered);
        $response = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $altered,
        ]);

        $this->assertSame(422, $response->status());
        $this->assertStringContainsString('version/build binding mismatch', (string) $response->json('error'));
        $update->refresh();
        $this->assertSame(LifecycleStatus::ACTIVATING_BACKEND, $update->status);
    }

    public function test_cutover_submission_consumes_new_grammar(): void
    {
        $update = $this->cutoverUpdate();
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        $result = $this->consumeCutoverViaTestRoute($update->id, $phrase);

        $this->assertSame('cutover', $result['action']);
        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $this->assertSame('consumed', $manifest[NonceAuthority::MANIFEST_KEY]['cutover']['state']);
        $this->assertSame('claimed', $manifest['nonce_claim']['phase']);
    }

    public function test_cutover_submission_rejects_full_checksum_drift_even_when_short_prefix_matches(): void
    {
        $update = $this->cutoverUpdate();
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $manifest['backend']['checksum'] = str_repeat('c', 12).str_repeat('d', 52);
        $update->forceFill(['manifest' => $manifest])->save();

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('backend_checksum mismatch');
        $this->consumeCutoverViaTestRoute($update->id, $phrase);
    }

    public function test_combined_cutover_exercises_both_operator_windows_and_up_gap(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_CUTOVER_NONCE, $update->status);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $cutover = $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $cutover->assertOk();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $cutover->json('status'));
        $this->assertFileExists($this->liveBackend.'/vendor/autoload.php');
        $this->assertFileDoesNotExist($this->liveFrontend.'/staged-only.txt');
        $this->assertFileExists($this->liveBackend.'/storage/framework/down');

        $afterNodeStop = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $afterNodeStop->assertOk();
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $afterNodeStop->json('status'));
        $this->assertFileExists($this->liveFrontend.'/staged-only.txt');
        $this->assertFileExists($this->liveBackend.'/storage/framework/down');

        // F2: Prove the site is live (no down file) while StartVerifier runs —
        // between artisan up and the terminal commit, not only at completion.
        FaultInjection::armObservation('combined_verify_window_down_absent');

        $afterNodeStart = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $afterNodeStart->assertOk();
        $this->assertSame(LifecycleStatus::COMPLETED, $afterNodeStart->json('status'));
        $this->assertFileDoesNotExist($this->liveBackend.'/storage/framework/down');
        $this->assertTrue(
            FaultInjection::observation('combined_verify_window_down_absent') === true,
            'Site must be live (no down file) while StartVerifier runs during the verification phase.',
        );
        $update->refresh();
        $manifest = (array) $update->manifest;
        $receipt = $manifest['provisional_receipt'] ?? [];
        $this->assertSame(0, $receipt['pre_cutover_migration_batch'] ?? null);
        $this->assertTrue($receipt['rollback_safe'] ?? false);
        $this->assertEqualsCanonicalizing([
            'legacy_read' => true,
            'build_v1_read' => true,
            'skipped' => true,
        ], $receipt['probe_results']['backend'] ?? []);
        $this->assertSame('frontend-fixture', $receipt['probe_results']['frontend']['build_id'] ?? null);
        $this->assertTrue($receipt['probe_results']['frontend']['homepage_ok'] ?? false);
        $this->assertTrue($receipt['probe_results']['frontend']['asset_ok'] ?? false);
        $this->assertContains(JournalPhase::AWAITING_FRONTEND_STOP, $receipt['journal_phases'] ?? []);
        $this->assertContains(JournalPhase::AWAITING_NODE_RESTART, $receipt['journal_phases'] ?? []);
        $this->assertContains(JournalPhase::COMPLETED, $receipt['journal_phases'] ?? []);
        $this->assertFileExists((string) ($manifest['provisional_receipt_path'] ?? ''));

        $phases = array_column($this->combinedJournal($issued['operation_id'])->entries($issued['operation_id']), 'phase');
        $frontendStopIndexes = array_keys($phases, JournalPhase::AWAITING_FRONTEND_STOP, true);
        $this->assertNotEmpty($frontendStopIndexes);
        $this->assertLessThan(
            end($frontendStopIndexes),
            array_search(JournalPhase::BACKEND_PROBED, $phases, true),
        );
        $this->assertLessThan(
            array_search(JournalPhase::COMPLETED, $phases, true),
            array_search(JournalPhase::AWAITING_NODE_RESTART, $phases, true),
        );
    }

    public function test_post_up_backend_probe_failure_re_enters_down_before_rollback(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_CUTOVER_NONCE, $update->status);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        // F6: Force the post-up backend probe to fail, and observe the down-file
        // state at the rollback rename point. The probe hook fires after artisan
        // up (leaveMaintenance); the rollback observation fires inside
        // rollbackCombined before the backend rename. If enterMaintenance is
        // removed before rollbackCombined, the observation records down-absent.
        FaultInjection::arm('before_backend_probe');
        FaultInjection::armObservation('combined_backend_rollback_down_present');

        $failed = $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $failed->status(), 'Post-up probe failure must surface as 422.');
        $update->refresh();

        // The down file was present at the backend rollback rename — proving
        // enterMaintenance re-ran BEFORE rollbackCombined performed any rename.
        $this->assertTrue(
            FaultInjection::observation('combined_backend_rollback_down_present') === true,
            'Maintenance must be re-entered (down file present) before rollbackCombined performs any backend rename.',
        );

        // The operation reached the rollback/recovery path without serving a
        // live backend restore while Laravel was up.
        $this->assertContains(
            (string) $update->status,
            [LifecycleStatus::FAILED, LifecycleStatus::CUTOVER_RECOVERY_REQUIRED],
            'Post-up probe failure must reach the rollback/recovery path.',
        );

        $journal = $this->combinedJournal($issued['operation_id']);
        $phases = array_column($journal->entries($issued['operation_id']), 'phase');
        $this->assertContains(JournalPhase::BACKEND_MOVED_TO_LIVE, $phases);
        $this->assertNotContains(JournalPhase::BACKEND_PROBED, $phases);
    }

    public function test_admin_cutover_resume_reachable_during_maintenance(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();

        // Put the TEST APPLICATION in maintenance mode (not the sandbox backend).
        $downFile = storage_path('framework/down');
        @mkdir(dirname($downFile), 0755, true);
        file_put_contents($downFile, json_encode(['retry_at' => now()->addHour()->getTimestamp()]));

        try {
            $response = $this->browserPost('/admin/cutover/resume', [
                'update_id' => $update->id,
                'phrase' => $phrase,
            ]);

            // F/A1: prove the real exempt endpoint executes successfully, not
            // merely that it returns something other than maintenance.
            $response->assertOk();
            $this->assertSame($issued['operation_id'], $response->json('operation_id'));
            $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $response->json('status'));
            $this->assertTrue($response->json('resumed'));

            // The exemption is narrow: public web and API routes remain blocked
            // by the same real maintenance middleware/down file.
            $public = $this->browserGet('/');
            $api = $this->browserGet('/api/v1/health');
            $public->assertStatus(503);
            $api->assertStatus(503);
            $this->assertStringContainsString('Service Unavailable', (string) $public->getContent());
            $this->assertStringContainsString('Service Unavailable', (string) $api->getContent());
        } finally {
            @unlink($downFile);
        }
    }

    public function test_bare_admin_panel_entry_reachable_during_maintenance(): void
    {
        // L1: Str::is('admin/*', 'admin') is false, so the prior exempt list
        // ['admin/*'] 503'd the natural panel entry `/admin` during artisan
        // down. The exemption must include the bare 'admin' path too.
        $this->actingAs($this->operator);
        $downFile = storage_path('framework/down');
        @mkdir(dirname($downFile), 0755, true);
        file_put_contents($downFile, json_encode(['retry_at' => now()->addHour()->getTimestamp()]));

        try {
            $panelEntry = $this->browserGet('/admin');

            // Filament may redirect (302) to login or render the dashboard; the
            // correctness invariant is "non-503", not a specific success code.
            $this->assertNotSame(
                503,
                $panelEntry->status(),
                'Bare /admin panel entry must be exempt from maintenance mode (L1).',
            );
        } finally {
            @unlink($downFile);
        }
    }

    public function test_pre_cutover_schema_state_fault_is_durable_and_same_claim_resumes(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        FaultInjection::arm('after_pre_cutover_schema_state:cutover');

        $failed = $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $this->assertSame(422, $failed->status());
        $update->refresh();
        $this->assertIsArray(((array) $update->manifest)['schema_migration_state'] ?? null);
        $this->assertSame(LifecycleStatus::ACTIVATING_BACKEND, $update->status);

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $resumed->assertOk();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $resumed->json('status'));
    }

    public function test_stage_missing_resume_converges_real_unjournaled_second_rename_crash(): void
    {
        // Fixup 07#1 (A residue): a real crash after the second backend rename
        // but before BACKEND_MOVED_TO_LIVE must converge through
        // reconcileCombinedSwap, not TypeError and not recovery. The
        // backend_snapshot_identity manifest field is absent in this scenario
        // and must be derived from the snapshot dir and persisted before the
        // swap helper is called.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        // Stop after the durable claim/schema state, then inject the exact
        // post-second-rename filesystem state without appending the MOVED phase.
        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $backendStage = (string) $manifest['backend_stage_dir'];
        $snapshot = dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
        $identities = new DirectoryIdentity(new AtomicFile);
        $manifest['backend_prior_identity'] = $identities->captureOrCreate(
            $this->liveBackend,
            DirectoryRole::Live,
            $operationId,
            (string) config('updater.current_version', '0.0.0'),
            ['prior_live_for' => $operationId],
        );
        $update->forceFill(['manifest' => $manifest])->save();
        $this->assertTrue(rename($this->liveBackend, $snapshot));
        $this->assertTrue(rename($backendStage, $this->liveBackend));
        $this->assertDirectoryDoesNotExist($backendStage);
        $this->assertDirectoryExists($snapshot);
        $this->assertFileExists($this->liveBackend.'/vendor/autoload.php');
        $this->assertFalse($this->combinedJournal($operationId)->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
        // Fixup 07#2: journal must prove the first rename actually happened.
        $this->combinedJournal($operationId)->append($operationId, 'backend_live_moved_to_snapshot', ['live' => $this->liveBackend, 'snapshot_target' => $snapshot]);
        $this->combinedJournal($operationId)->append($operationId, 'before_backend_stage_to_live', ['stage' => $backendStage, 'live_target' => $this->liveBackend]);
        // Crucial: snapshot identity MUST NOT have been pre-recorded, since the
        // crash happened before facade reconciliation.
        $this->assertNull($manifest['backend_snapshot_identity'] ?? null);

        // Resume must reconcile the swap and continue past the backend window.
        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(200, $resumed->status(), 'Resume must reach AWAITING_FRONTEND_STOP after reconciling the unjournaled swap.');
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $resumed->json('status'));
        $update->refresh();
        $this->assertNotSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status, 'Real unjournaled crash must not enter recovery.');
        $this->assertTrue(
            $this->combinedJournal($operationId)->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE),
            'Reconciled swap must journal BACKEND_MOVED_TO_LIVE.',
        );
        $persisted = (array) $update->manifest;
        $this->assertIsArray($persisted['backend_snapshot_identity'] ?? null, 'Snapshot identity must be persisted on resume.');
    }

    public function test_stage_present_resume_rejects_snapshot_with_path_different_from_persisted_prior_identity(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $backendStage = (string) $manifest['backend_stage_dir'];
        $snapshot = dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
        $identities = new DirectoryIdentity(new AtomicFile);
        $priorIdentity = $identities->captureOrCreate(
            $this->liveBackend,
            DirectoryRole::Live,
            $operationId,
            (string) config('updater.current_version', '0.0.0'),
            ['prior_live_for' => $operationId],
        );
        $manifest['backend_prior_identity'] = $priorIdentity;
        unset($manifest['backend_snapshot_identity']);
        $update->forceFill(['manifest' => $manifest])->save();

        // Live stays present so maintenance entry succeeds and execution reaches
        // the stage-present identity guard. A leftover snapshot tree carries an
        // internally consistent marker (same role/op/build/digest) but its
        // immutable recorded path points at the snapshot location, not the live
        // backend path captured in the persisted prior identity.
        File::ensureDirectoryExists($snapshot.'/storage/framework');
        File::ensureDirectoryExists($snapshot.'/bootstrap/cache');
        File::ensureDirectoryExists($snapshot.'/vendor');
        $replacementIdentity = $priorIdentity;
        $replacementIdentity['path'] = $snapshot;
        file_put_contents(
            $identities->markerPath($snapshot),
            json_encode($replacementIdentity, JSON_THROW_ON_ERROR),
        );

        $renamesBeforeResume = FaultInjection::renameCount();
        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $this->assertSame(
            $renamesBeforeResume,
            FaultInjection::renameCount(),
            'Path-different snapshot must be rejected before any cutover rename.',
        );
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertDirectoryExists($this->liveBackend);
        $this->assertFileExists($this->liveBackend.'/vendor/autoload.php');
        $this->assertDirectoryExists($backendStage);
        $this->assertDirectoryExists($snapshot);
        $this->assertFalse($this->combinedJournal($operationId)->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
    }

    public function test_missing_backend_identity_fields_cannot_self_authenticate_replaced_snapshot(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $backendStage = (string) $manifest['backend_stage_dir'];
        $snapshot = dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
        $this->assertTrue(rename($this->liveBackend, $snapshot));
        $this->assertTrue(rename($backendStage, $this->liveBackend));
        $journal = $this->combinedJournal($operationId);
        $journal->append($operationId, 'backend_live_moved_to_snapshot');
        $journal->append($operationId, 'before_backend_stage_to_live');

        $identity = new DirectoryIdentity(new AtomicFile);
        file_put_contents($identity->markerPath($snapshot), json_encode([
            'operation_id' => 'attacker-operation',
            'role' => DirectoryRole::Live->value,
            'build_id' => 'attacker-prior-build',
            'digest' => hash('sha256', 'attacker-operation|live|attacker-prior-build'),
            'path' => $snapshot,
        ], JSON_THROW_ON_ERROR));
        unset($manifest['backend_prior_identity'], $manifest['backend_snapshot_identity']);
        $update->forceFill(['manifest' => $manifest])->save();

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::RECOVERY_REQUIRED));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
    }

    public function test_fabricated_backend_swap_topology_without_journal_phases_is_rejected(): void
    {
        // Fixup 07#2 (D provenance): topology alone (stage-missing + snapshot
        // present + live-matches-stage-identity) without the rename-boundary
        // journal phases must NOT promote the missing-backend exception.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $backendStage = (string) $manifest['backend_stage_dir'];
        $snapshot = dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
        $identities = new DirectoryIdentity(new AtomicFile);
        $manifest['backend_prior_identity'] = $identities->captureOrCreate(
            $this->liveBackend,
            DirectoryRole::Live,
            $operationId,
            (string) config('updater.current_version', '0.0.0'),
            ['prior_live_for' => $operationId],
        );
        $update->forceFill(['manifest' => $manifest])->save();
        // Fabricate the post-second-rename FS state WITHOUT journal phases.
        $this->assertTrue(rename($this->liveBackend, $snapshot));
        $this->assertTrue(rename($backendStage, $this->liveBackend));
        $this->assertDirectoryDoesNotExist($backendStage);
        $this->assertDirectoryExists($snapshot);
        $this->assertFileExists($this->liveBackend.'/vendor/autoload.php');
        $this->assertFalse(
            $this->combinedJournal($operationId)->hasPhase($operationId, 'backend_live_moved_to_snapshot'),
        );
        $this->assertFalse(
            $this->combinedJournal($operationId)->hasPhase($operationId, 'before_backend_stage_to_live'),
        );

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status(), 'Topology-only fabricated state must be rejected.');
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status, 'Missing journal provenance must enter recovery.');
    }

    public function test_stage_missing_resume_rejects_tampered_backend_snapshot(): void
    {
        // A/F4: crash after stage → live but before BACKEND_MOVED_TO_LIVE,
        // tamper the pre-cutover snapshot, then resume. Live=new alone is not
        // sufficient: resume must prove snapshot=old by exact identity.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        // Stop after the durable claim/schema state, then inject the exact
        // post-second-rename filesystem state without appending the MOVED phase.
        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $backendStage = (string) $manifest['backend_stage_dir'];
        $snapshot = dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$operationId;
        $identities = new DirectoryIdentity(new AtomicFile);
        $manifest['backend_prior_identity'] = $identities->captureOrCreate(
            $this->liveBackend,
            DirectoryRole::Live,
            $operationId,
            (string) config('updater.current_version', '0.0.0'),
            ['prior_live_for' => $operationId],
        );
        $update->forceFill(['manifest' => $manifest])->save();
        $this->assertTrue(rename($this->liveBackend, $snapshot));
        $this->assertTrue(rename($backendStage, $this->liveBackend));
        $this->assertDirectoryDoesNotExist($backendStage);
        $this->assertDirectoryExists($snapshot);
        $this->assertFileExists($this->liveBackend.'/vendor/autoload.php');
        $this->assertFalse($this->combinedJournal($operationId)->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE));
        // Fixup 07#2: prove the rename-boundary phases actually happened so
        // assertCombinedResumeIdentities does not bounce on provenance first.
        $this->combinedJournal($operationId)->append($operationId, 'backend_live_moved_to_snapshot', ['live' => $this->liveBackend, 'snapshot_target' => $snapshot]);
        $this->combinedJournal($operationId)->append($operationId, 'before_backend_stage_to_live', ['stage' => $backendStage, 'live_target' => $this->liveBackend]);

        $markerPath = $identities->markerPath($snapshot);
        $marker = json_decode((string) file_get_contents($markerPath), true, 512, JSON_THROW_ON_ERROR);
        $marker['build_id'] = 'tampered-prior-build';
        file_put_contents($markerPath, json_encode($marker, JSON_THROW_ON_ERROR));

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $this->assertStringContainsString('snapshot', (string) $resumed->json('error'));
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertFalse(
            $this->combinedJournal($operationId)->hasPhase($operationId, JournalPhase::BACKEND_MOVED_TO_LIVE),
            'Tampered snapshot must not be reconciled as a completed backend swap.',
        );
    }

    public function test_backend_stage_drift_blocks_resume_even_after_prior_identity_persisted(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $update->refresh();
        $manifest = (array) $update->manifest;
        $backendStage = (string) $manifest['backend_stage_dir'];
        $identities = new DirectoryIdentity(new AtomicFile);
        $manifest['backend_prior_identity'] = $identities->captureOrCreate(
            $this->liveBackend,
            DirectoryRole::Live,
            (string) $manifest['operation_id'],
            'prior-backend-build',
        );
        $update->forceFill(['manifest' => $manifest])->save();
        $markerPath = $identities->markerPath($backendStage);
        $marker = json_decode((string) file_get_contents($markerPath), true, 512, JSON_THROW_ON_ERROR);
        $marker['build_id'] = 'drifted-backend-build';
        file_put_contents($markerPath, json_encode($marker, JSON_THROW_ON_ERROR));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        $response = $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $response->status());
        // F7: assertCombinedResumeIdentities now runs before performBackendCutover,
        // so the drift is caught by the combined identity check.
        $this->assertStringContainsString('identity drifted', (string) $response->json('error'));
        $this->assertFileDoesNotExist(dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$manifest['operation_id']);
    }

    public function test_missing_frontend_stage_blocks_backend_resume_before_any_rename(): void
    {
        // D/F7: both member stages must still exist and match their exact
        // identities on ACTIVATING_BACKEND resume. Deleting the frontend stage
        // must fail closed before the backend's first rename.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $this->assertSame(LifecycleStatus::ACTIVATING_BACKEND, $update->status);
        $manifest = (array) $update->manifest;
        $frontendStage = (string) ($manifest['stage_dir'] ?? '');
        $this->assertDirectoryExists($frontendStage);
        $this->rmrf($frontendStage);

        $response = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $response->status());
        $this->assertStringContainsString('stage is missing', (string) $response->json('error'));
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertFileDoesNotExist(
            dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$issued['operation_id'],
            'Missing frontend stage must block before the first backend rename.',
        );
    }

    public function test_frontend_second_rename_process_death_resumes_through_reconcile_half_swap(): void
    {
        // Fixup 07#4 (D regression): simulate a real process death AFTER
        // frontend stage→live but BEFORE STAGE_MOVED_TO_LIVE is journaled.
        // Unlike a catchable fault, no same-request convergeWhileLocksHeld runs.
        // Resume must route the journal-proven topology through
        // reconcileHalfSwap and reach AWAITING_NODE_RESTART, not recovery.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        // Complete backend window; row now waits for operator Node stop.
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertOk();

        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $update->status);
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $frontendStage = (string) $manifest['stage_dir'];
        $rollbackDir = $this->sandbox.'/releases/snapshot/'.$operationId.'/frontend';
        File::ensureDirectoryExists(dirname($rollbackDir));
        $this->assertDirectoryExists($frontendStage);
        $this->assertDirectoryDoesNotExist($rollbackDir);

        // Simulate the exact process-death boundary. Both rename-intent phases
        // are durable; the second rename happened; its post phase is absent.
        $journal = $this->combinedJournal($operationId);
        $journal->append($operationId, JournalPhase::BEFORE_LIVE_TO_ROLLBACK, [
            'live' => $this->liveFrontend,
            'holding' => $rollbackDir,
        ]);
        $this->assertTrue(rename($this->liveFrontend, $rollbackDir));
        $journal->append($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK, [
            'holding' => $rollbackDir,
        ]);
        $journal->append($operationId, JournalPhase::BEFORE_STAGE_TO_LIVE, [
            'incoming' => $frontendStage,
            'live' => $this->liveFrontend,
        ]);
        $this->assertTrue(rename($frontendStage, $this->liveFrontend));
        $this->assertDirectoryDoesNotExist($frontendStage);
        $this->assertDirectoryExists($rollbackDir);
        $this->assertFileExists($this->liveFrontend.'/staged-only.txt');
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));

        // No catchable exception occurred; same-request convergence never ran.
        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(200, $resumed->status(), (string) $resumed->json('error'));
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $resumed->json('status'));
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $update->status);
        $this->assertTrue($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));
        $this->assertFalse((new RecoveryMarker($this->controlRoot(), new AtomicFile))->isRequired($operationId));
    }

    public function test_frontend_second_rename_reconciliation_requires_exact_live_and_holding_identities(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertOk();

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $frontendStage = (string) $manifest['stage_dir'];
        $rollbackDir = $this->sandbox.'/releases/snapshot/'.$operationId.'/frontend';
        File::ensureDirectoryExists(dirname($rollbackDir));
        $journal = $this->combinedJournal($operationId);
        $journal->append($operationId, JournalPhase::BEFORE_LIVE_TO_ROLLBACK);
        $this->assertTrue(rename($this->liveFrontend, $rollbackDir));
        $journal->append($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK);
        $journal->append($operationId, JournalPhase::BEFORE_STAGE_TO_LIVE);
        $this->assertTrue(rename($frontendStage, $this->liveFrontend));

        $identity = new DirectoryIdentity(new AtomicFile);
        $stageMarker = json_decode(
            (string) file_get_contents($identity->markerPath($this->liveFrontend)),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $stageMarker['role'] = DirectoryRole::Snapshot->value;
        $stageMarker['digest'] = hash('sha256', $stageMarker['operation_id'].'|snapshot|'.$stageMarker['build_id']);
        file_put_contents($identity->markerPath($this->liveFrontend), json_encode($stageMarker, JSON_THROW_ON_ERROR));

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));
    }

    public function test_frontend_second_rename_reconciliation_rejects_partial_stage_identity(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertOk();

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $frontendStage = (string) $manifest['stage_dir'];
        $rollbackDir = $this->sandbox.'/releases/snapshot/'.$operationId.'/frontend';
        File::ensureDirectoryExists(dirname($rollbackDir));
        $journal = $this->combinedJournal($operationId);
        $journal->append($operationId, JournalPhase::BEFORE_LIVE_TO_ROLLBACK);
        $this->assertTrue(rename($this->liveFrontend, $rollbackDir));
        $journal->append($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK);
        $journal->append($operationId, JournalPhase::BEFORE_STAGE_TO_LIVE);
        $this->assertTrue(rename($frontendStage, $this->liveFrontend));
        unset($manifest['stage_identity']['path']);
        $update->forceFill(['manifest' => $manifest])->save();

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));
    }

    public function test_frontend_second_rename_reconciliation_rejects_tampered_holding_identity(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertOk();

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $frontendStage = (string) $manifest['stage_dir'];
        $rollbackDir = $this->sandbox.'/releases/snapshot/'.$operationId.'/frontend';
        File::ensureDirectoryExists(dirname($rollbackDir));
        $journal = $this->combinedJournal($operationId);
        $journal->append($operationId, JournalPhase::BEFORE_LIVE_TO_ROLLBACK);
        $this->assertTrue(rename($this->liveFrontend, $rollbackDir));
        $journal->append($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK);
        $journal->append($operationId, JournalPhase::BEFORE_STAGE_TO_LIVE);
        $this->assertTrue(rename($frontendStage, $this->liveFrontend));

        $identity = new DirectoryIdentity(new AtomicFile);
        $holdingMarker = json_decode(
            (string) file_get_contents($identity->markerPath($rollbackDir)),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $holdingMarker['build_id'] = 'tampered-holding-build';
        $holdingMarker['digest'] = hash(
            'sha256',
            $holdingMarker['operation_id'].'|'.$holdingMarker['role'].'|'.$holdingMarker['build_id'],
        );
        file_put_contents($identity->markerPath($rollbackDir), json_encode($holdingMarker, JSON_THROW_ON_ERROR));

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));
    }

    public function test_frontend_second_rename_reconciliation_requires_second_rename_intent(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertOk();

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $frontendStage = (string) $manifest['stage_dir'];
        $rollbackDir = $this->sandbox.'/releases/snapshot/'.$operationId.'/frontend';
        File::ensureDirectoryExists(dirname($rollbackDir));
        $journal = $this->combinedJournal($operationId);
        $journal->append($operationId, JournalPhase::BEFORE_LIVE_TO_ROLLBACK);
        $this->assertTrue(rename($this->liveFrontend, $rollbackDir));
        $journal->append($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK);
        $this->assertTrue(rename($frontendStage, $this->liveFrontend));
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::BEFORE_STAGE_TO_LIVE));

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));
    }

    public function test_frontend_second_rename_reconciliation_rejects_missing_holding_tree(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertOk();

        $update->refresh();
        $manifest = (array) $update->manifest;
        $operationId = (string) $manifest['operation_id'];
        $frontendStage = (string) $manifest['stage_dir'];
        $rollbackDir = $this->sandbox.'/releases/snapshot/'.$operationId.'/frontend';
        File::ensureDirectoryExists(dirname($rollbackDir));
        $journal = $this->combinedJournal($operationId);
        $journal->append($operationId, JournalPhase::BEFORE_LIVE_TO_ROLLBACK);
        $this->assertTrue(rename($this->liveFrontend, $rollbackDir));
        $journal->append($operationId, JournalPhase::LIVE_MOVED_TO_ROLLBACK);
        $journal->append($operationId, JournalPhase::BEFORE_STAGE_TO_LIVE);
        $this->assertTrue(rename($frontendStage, $this->liveFrontend));
        $this->rmrf($rollbackDir);

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $resumed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertFalse($journal->hasPhase($operationId, JournalPhase::STAGE_MOVED_TO_LIVE));
    }

    public function test_mid_frontend_rename_crash_rolls_back_via_journal_and_operator_window(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        FaultInjection::arm('after_rename:activation_incoming_to_live');

        $failedSwap = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $this->assertSame(422, $failedSwap->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_STOP, $update->status, (string) $update->error);
        $this->assertFileExists($this->liveFrontend.'/staged-only.txt');
        $this->assertContains(
            JournalPhase::STAGE_MOVED_TO_LIVE,
            array_column($this->combinedJournal($issued['operation_id'])->entries($issued['operation_id']), 'phase'),
        );

        $afterRollbackStop = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $afterRollbackStop->assertOk();
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_START, $afterRollbackStop->json('status'));
        $this->assertFileExists($this->liveFrontend.'/keep-live.txt');
        $this->assertFileDoesNotExist($this->liveFrontend.'/staged-only.txt');

        $verifiedRollback = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $verifiedRollback->assertOk();
        $this->assertSame(LifecycleStatus::ROLLED_BACK, $verifiedRollback->json('status'));
        $this->assertFileDoesNotExist($this->liveBackend.'/storage/framework/down');
    }

    public function test_resume_refuses_external_recovery_marker_even_with_resumable_row(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $update->refresh();
        $this->assertSame(LifecycleStatus::ACTIVATING_BACKEND, $update->status);
        (new RecoveryMarker($this->controlRoot(), new AtomicFile))->markRequired(
            $issued['operation_id'],
            ['reason' => 'test_marker_only_recovery'],
        );

        $response = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $response->status());
        $this->assertStringContainsString('External recovery marker', (string) $response->json('error'));
        $this->assertFileDoesNotExist(
            dirname($this->liveBackend).'/'.BackendOperationPurpose::CombinedCutover->snapshotPrefix().$issued['operation_id'],
        );
    }

    public function test_generic_verify_window_failure_persists_down_row_and_journal(): void
    {
        // Fixup 07#5: failure after Laravel UP but outside the direct
        // StartVerifier catch must re-enter maintenance and persist BOTH the
        // AWAITING_ROLLBACK_STOP row and journal phase.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $update->status);

        FaultInjection::arm('after_frontend_verify_window_up');
        $failed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $failed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_STOP, $update->status);
        $this->assertFileExists($this->liveBackend.'/storage/framework/down');
        $this->assertTrue(
            $this->combinedJournal($issued['operation_id'])->hasPhase($issued['operation_id'], JournalPhase::AWAITING_ROLLBACK_STOP),
            'Generic verify-window failure must journal AWAITING_ROLLBACK_STOP with the row.',
        );
    }

    public function test_generic_verify_enter_maintenance_failure_leaves_no_rollback_wait_evidence(): void
    {
        // Fixup 07#5: if maintenance re-entry itself fails, neither the
        // rollback-wait row nor its journal phase may be persisted.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $update->status);

        FaultInjection::arm('after_frontend_verify_window_up');
        FaultInjection::arm('before_schema_enter_maintenance');
        $failed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $failed->status());
        $update->refresh();
        $this->assertNotSame(LifecycleStatus::AWAITING_ROLLBACK_STOP, $update->status);
        $this->assertFalse(
            $this->combinedJournal($issued['operation_id'])->hasPhase($issued['operation_id'], JournalPhase::AWAITING_ROLLBACK_STOP),
            'Failed maintenance re-entry must not leave rollback-wait journal evidence.',
        );
    }

    public function test_direct_verify_failure_commits_rollback_wait_row_before_journal_and_repairs_on_resume(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();

        FaultInjection::arm('before_combined_start_verifier');
        FaultInjection::armPersistent('before_journal:'.JournalPhase::AWAITING_ROLLBACK_STOP);
        $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $journal = $this->combinedJournal($issued['operation_id']);
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_STOP, $update->status);
        $this->assertFalse($journal->hasPhase($issued['operation_id'], JournalPhase::AWAITING_ROLLBACK_STOP));

        FaultInjection::reset();
        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(200, $resumed->status(), (string) $resumed->json('error'));
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_START, $resumed->json('status'));
        $this->assertTrue($journal->hasPhase($issued['operation_id'], JournalPhase::AWAITING_ROLLBACK_STOP));
    }

    public function test_generic_verify_failure_commits_rollback_wait_row_before_journal(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();

        FaultInjection::arm('after_frontend_verify_window_up');
        FaultInjection::armPersistent('before_journal:'.JournalPhase::AWAITING_ROLLBACK_STOP);
        $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ])->assertStatus(422);

        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_STOP, $update->status);
        $this->assertFalse(
            $this->combinedJournal($issued['operation_id'])->hasPhase(
                $issued['operation_id'],
                JournalPhase::AWAITING_ROLLBACK_STOP,
            ),
        );
    }

    public function test_journal_ahead_of_prewait_row_fails_closed_to_rollback_on_resume(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $update->status);
        $this->combinedJournal($issued['operation_id'])->append(
            $issued['operation_id'],
            JournalPhase::AWAITING_ROLLBACK_STOP,
            ['reason' => 'simulated_journal_ahead_crash'],
        );

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(200, $resumed->status(), (string) $resumed->json('error'));
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_START, $resumed->json('status'));
        $update->refresh();
        $this->assertNotSame(LifecycleStatus::COMPLETED, $update->status);
        $this->assertArrayNotHasKey('verification', (array) $update->manifest);
    }

    public function test_verify_failure_is_down_before_rollback_wait_persist_crash(): void
    {
        // E: StartVerifier fails while Laravel is UP. Inject a second crash after
        // rollback-wait row/journal persistence. The down file must already exist.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->assertFileExists($this->liveBackend.'/storage/framework/down');

        FaultInjection::arm('before_combined_start_verifier');
        FaultInjection::arm('after_verify_failure_wait_persisted');
        $failed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $failed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_STOP, $update->status);
        $this->assertFileExists(
            $this->liveBackend.'/storage/framework/down',
            'Laravel must be down before AWAITING_ROLLBACK_STOP is durable.',
        );
        $this->assertTrue(
            $this->combinedJournal($issued['operation_id'])->hasPhase($issued['operation_id'], JournalPhase::AWAITING_ROLLBACK_STOP),
        );
    }

    public function test_verified_up_gap_crash_resumes_to_completed_without_terminal_down(): void
    {
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        FaultInjection::arm('after_combined_maintenance_exit');

        $failed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $this->assertSame(422, $failed->status());
        $update->refresh();
        $this->assertNotSame(LifecycleStatus::COMPLETED, $update->status);
        $this->assertFileDoesNotExist($this->liveBackend.'/storage/framework/down');
        $this->assertIsArray(((array) $update->manifest)['verification'] ?? null);

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $resumed->assertOk();
        $this->assertSame(LifecycleStatus::COMPLETED, $resumed->json('status'));
        $this->assertFileDoesNotExist($this->liveBackend.'/storage/framework/down');
    }

    public function test_cutover_resume_uses_explicit_cutover_dispatch_not_frontend_activation(): void
    {
        $update = $this->cutoverUpdate();
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->consumeCutoverViaTestRoute($update->id, $phrase);

        $response = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $response->status());
        $this->assertStringContainsString('Cannot resume combined cutover', (string) $response->json('error'));
        $this->assertStringNotContainsString('expected awaiting_frontend_stop', (string) $response->json('error'));
    }

    public function test_resume_rejects_transplanted_claim_with_mismatched_operation_id(): void
    {
        $update = $this->cutoverUpdate();
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->consumeCutoverViaTestRoute($update->id, $phrase);

        // Transplant the claim onto a different operation_id.
        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $manifest['nonce_claim']['operation_id'] = 'foreign-operation-id';
        $update->forceFill(['manifest' => $manifest])->save();

        $response = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $response->status());
        $this->assertStringContainsString('operation_id does not match', (string) $response->json('error'));
    }

    public function test_resume_rejects_claim_when_challenge_attestation_drifts(): void
    {
        $update = $this->cutoverUpdate();
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->consumeCutoverViaTestRoute($update->id, $phrase);

        // Tamper with the stored challenge's attestation_id.
        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $manifest[NonceAuthority::MANIFEST_KEY]['cutover']['attestation_id'] = 'tampered-id';
        $update->forceFill(['manifest' => $manifest])->save();

        $response = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        $this->assertSame(422, $response->status());
        $this->assertStringContainsString('attestation_id does not match', (string) $response->json('error'));
    }

    public function test_valid_submission_activates(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        $result = $this->activateViaRoute($update->id, $phrase);

        $this->assertSame($issued['operation_id'], $result['operation_id']);
        $this->assertSame('activate', $result['action']);
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $result['status']);
    }

    public function test_valid_rollback_submission(): void
    {
        $update = $this->stageActivateAndAwaitRollback();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ROLLBACK);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        $result = $this->rollbackViaRoute($update->id, $phrase);

        $this->assertSame('rollback', $result['action']);
        $this->assertSame(LifecycleStatus::AWAITING_ROLLBACK_START, $result['status']);
    }

    public function test_consumed_nonce_cannot_start_second_operation(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->activateViaRoute($update->id, $phrase);

        // After activation, the nonce is consumed. Even if we reset status,
        // the consumed challenge cannot authorize a second operation.
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
        try {
            $this->activateViaRoute($update->id, $phrase);
            $this->fail('expected consumed nonce rejection');
        } catch (ControlPlaneException $e) {
            // Either "No live cutover challenge" or status error is acceptable —
            // the point is the consumed nonce cannot start a second operation.
            $this->assertTrue(
                str_contains($e->getMessage(), 'No live cutover challenge')
                || str_contains($e->getMessage(), 'nonce mismatch')
                || str_contains($e->getMessage(), 'status'),
                'Consumed nonce must be rejected: '.$e->getMessage(),
            );
        }
    }

    // ---------------------------------------------------------------- binding validation

    public function test_session_mismatch_invalidates_challenge(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        // Rotate the browser session (simulates session rotation / different tab).
        $this->rotateBrowserSession();
        $this->loginAsBrowser($this->operator);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('session');
        $this->activateViaRoute($update->id, $phrase);
    }

    public function test_session_mismatch_rejection_persists_after_transaction_rollback(): void
    {
        // SEC02 regression: invalidateLive writes inside the outer DB::transaction.
        // Without the fix, the ControlPlaneException rollback undoes the save(),
        // leaving the challenge state as 'live' despite the rejection.
        // With the fix, applyRejection() re-applies invalidateLive after rollback.
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);

        // Rotate the browser session to trigger session_hmac_mismatch rejection.
        $this->rotateBrowserSession();
        $this->loginAsBrowser($this->operator);

        // The invalid phrase triggers the session check, which carries
        // invalidation context through ControlPlaneException::rejectionContext().
        try {
            $this->activateViaRoute($update->id, 'invalid phrase');
            $this->fail('Expected ControlPlaneException for session mismatch');
        } catch (ControlPlaneException $e) {
            $this->assertStringContainsString('session', $e->getMessage());
        }

        // Re-read the update from the database (not the in-memory model).
        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $challengeState = $manifest[NonceAuthority::MANIFEST_KEY]['activate']['state'] ?? null;

        // Without SEC02 fix: 'live' (invalidateLive rolled back).
        // With SEC02 fix: 'invalidated' (applyRejection persisted it post-rollback).
        $this->assertSame(
            'invalidated',
            $challengeState,
            'Challenge must be invalidated after session-mismatch rejection survived transaction rollback (SEC02)',
        );
    }

    public function test_expired_challenge_rejected(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        $this->travel(6)->minutes();

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('expired');
        $this->activateViaRoute($update->id, $phrase);
    }

    public function test_malformed_phrase_rejected(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);
        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('malformed');
        $this->activateViaRoute($update->id, 'garbage input');
    }

    public function test_wrong_nonce_rejected(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $wrongPhrase = $issued['phrase_prefix'].' '.str_repeat('A', 26);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('nonce mismatch');
        $this->activateViaRoute($update->id, $wrongPhrase);
    }

    // ---------------------------------------------------------------- role / auth

    public function test_non_admin_it_cannot_issue(): void
    {
        $update = $this->stageAndAwait();
        $staff = User::factory()->create(['role' => 'staff_humas', 'is_active' => true]);
        $this->actingAs($staff);

        // A2: the admin.role:admin_it route middleware rejects staff_humas
        // before the controller's domain check ever runs.
        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('Forbidden.');
        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
    }

    public function test_inactive_admin_it_cannot_issue(): void
    {
        $update = $this->stageAndAwait();
        $inactive = User::factory()->create(['role' => 'admin_it', 'is_active' => false]);

        // Login the inactive user via a fresh browser session. The Filament
        // Authenticate middleware + domain check reject inactive users with 403.
        $this->bootBrowserSession();
        $this->loginAsBrowser($inactive);

        $response = $this->browserPost('/admin/cutover/issue', [
            'update_id' => $update->id,
            'action' => NonceAuthority::ACTION_ACTIVATE,
        ]);

        $this->assertSame(403, $response->status(), 'Inactive admin_it must be rejected.');
    }

    public function test_unauthenticated_cannot_issue(): void
    {
        $update = $this->stageAndAwait();
        // Log out to simulate unauthenticated context.
        auth()->logout();

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('authenticated');
        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
    }

    // ---------------------------------------------------------------- rate limits

    public function test_issue_rate_limit_3_per_10_minutes(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('rate limit');
        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
    }

    public function test_failed_submit_rate_limit_5_per_5_minutes(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $wrongPhrase = $issued['phrase_prefix'].' '.str_repeat('B', 26);

        for ($i = 0; $i < 5; $i++) {
            try {
                $this->activateViaRoute($update->id, $wrongPhrase);
            } catch (ControlPlaneException) {
                // expected
            }
        }

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('rate limit');
        $this->activateViaRoute($update->id, $wrongPhrase);
    }

    // ---------------------------------------------------------------- HMAC key

    public function test_missing_hmac_key_refuses(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);
        config(['updater.v2.nonce.session_hmac_key' => '']);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('SESSION_HMAC_KEY');
        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
    }

    // ---------------------------------------------------------------- crash semantics

    public function test_pre_swap_abort_requires_reissue(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        FaultInjection::arm('before_rename:activation_live_to_holding');

        try {
            $this->activateViaRoute($update->id, $phrase);
            $this->fail('expected pre-swap abort');
        } catch (ControlPlaneException) {
            // expected — pre-swap fault aborted before any filesystem mutation
        }

        $update->refresh();
        // Pre-swap abort: status stays at awaiting_frontend_stop.
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $update->status);

        // Consumed nonce cannot be reused — require reissue.
        FaultInjection::reset();
        $reissued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $newPhrase = $reissued['phrase_prefix'].' '.$reissued['plaintext'];
        $result = $this->activateViaRoute($update->id, $newPhrase);
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $result['status']);
    }

    public function test_post_rename_reconciles_same_operation(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        FaultInjection::arm('after_rename:activation_incoming_to_live');

        try {
            $this->activateViaRoute($update->id, $phrase);
            $this->fail('expected post-rename fault');
        } catch (ControlPlaneException) {
            // expected
        }

        // Convergence should have advanced to awaiting_frontend_start.
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
    }

    // ---------------------------------------------------------------- production nonce gating

    public function test_direct_activate_refused_when_nonce_required(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);
        config(['updater.v2.nonce.require_in_testing' => true]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('Filament nonce');
        $this->makeOps()->activate($update->id);
    }

    public function test_direct_rollback_refused_when_nonce_required(): void
    {
        $update = $this->stageActivateAndAwaitRollback();
        $this->actingAs($this->operator);
        config(['updater.v2.nonce.require_in_testing' => true]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('Filament nonce');
        $this->makeOps()->rollback($update->id);
    }

    // ---------------------------------------------------------------- audit history

    public function test_h1_pre_persist_crash_rolls_back_claim_and_same_phrase_retries(): void
    {
        // H1: the test-only hook fires after nonce validation/consumption but
        // before schema_migration_state is written. Because both operations are
        // in ONE row transaction, the injected crash rolls back the claim and
        // status together. The same phrase remains valid and retries cleanly;
        // pre-H1 this gap left ACTIVATING_BACKEND + consumed claim + no schema
        // state and permanently bricked resume.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        FaultInjection::arm('after_claim_before_schema_state:cutover');

        $failed = $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $this->assertSame(422, $failed->status());

        $update->refresh();
        $manifestAfterCrash = (array) $update->manifest;
        $this->assertSame(LifecycleStatus::AWAITING_CUTOVER_NONCE, $update->status);
        $this->assertArrayNotHasKey('schema_migration_state', $manifestAfterCrash);
        $this->assertArrayNotHasKey('nonce_claim', $manifestAfterCrash);
        $this->assertSame(
            'live',
            $manifestAfterCrash[NonceAuthority::MANIFEST_KEY][NonceAuthority::ACTION_CUTOVER]['state'] ?? null,
            'Atomic rollback must restore the cutover challenge to live.',
        );

        // Same phrase is still valid because nonce consumption rolled back.
        $retried = $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $retried->assertOk();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $retried->json('status'));
        $update->refresh();
        $this->assertIsArray(((array) $update->manifest)['schema_migration_state'] ?? null);
    }

    public function test_h1_missing_schema_state_on_combined_resume_marks_recovery(): void
    {
        // Defense-in-depth for legacy/pre-H1 rows: a consumed combined claim in
        // ACTIVATING_BACKEND with no schema state must become visibly recoverable,
        // never hit handleCombinedFailure's former silent return.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        FaultInjection::arm('after_pre_cutover_schema_state:cutover');
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase]);

        $update->refresh();
        $manifest = (array) $update->manifest;
        unset($manifest['schema_migration_state']);
        $update->forceFill(['manifest' => $manifest])->save();

        $resumed = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $this->assertSame(422, $resumed->status());
        $update->refresh();
        $this->assertSame(LifecycleStatus::CUTOVER_RECOVERY_REQUIRED, $update->status);
        $this->assertTrue((new RecoveryMarker($this->controlRoot(), new AtomicFile))->isRequired($issued['operation_id']));
    }

    public function test_m2_non_controlplane_throwable_during_rollback_combined_enters_recovery(): void
    {
        // M2: a Throwable that is neither SchemaRecoveryRequired nor
        // ControlPlaneException (e.g., a generic RuntimeException rethrown via
        // Journal::append's fault hook) during rollbackCombined must enter
        // CUTOVER_RECOVERY_REQUIRED, not escape without a marker. Pre-M2 the
        // final catch arm did not exist and such a throwable propagated
        // uncaught, leaving the row mid-mutation with no recovery marker.
        //
        // Setup: drive the operation to ACTIVATING_BACKEND, then fail the
        // post-up probe so handleCombinedFailure runs and reaches its final
        // rollback block. Arm a RuntimeException on the journal append that
        // fires inside BootstrapService::rollback() (called from
        // rollbackCombined) to inject the non-ControlPlane Throwable.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];

        // backend rename completes; BACKEND_MOVED_TO_LIVE is journaled; then
        // the post-up probe throws (one-shot ControlPlaneException).
        FaultInjection::arm('before_backend_probe');
        // When handleCombinedFailure reaches its rollback block, rollbackCombined
        // will call BootstrapService::rollback(), whose first journal append is
        // 'before_backend_live_to_rollback'. Inject a NON-ControlPlane
        // Throwable there so only the M2 catch (\Throwable) arm can catch it.
        FaultInjection::arm(
            'before_journal:before_backend_live_to_rollback',
            new \RuntimeException('M2: simulated non-control-plane rollback failure'),
        );

        $failed = $this->browserPost('/admin/cutover/cutover', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        // The original RuntimeException is rethrown, so the HTTP boundary
        // returns 500. The M2 invariant is the durable recovery row/marker,
        // asserted below — not exception type conversion.
        $this->assertSame(500, $failed->status());

        $update->refresh();
        $this->assertSame(
            LifecycleStatus::CUTOVER_RECOVERY_REQUIRED,
            $update->status,
            'M2: non-ControlPlane Throwable during rollbackCombined must enter CUTOVER_RECOVERY_REQUIRED.',
        );

        $recoveryMarker = new RecoveryMarker($this->controlRoot(), new AtomicFile);
        $this->assertTrue(
            $recoveryMarker->isRequired($issued['operation_id']),
            'M2: durable recovery marker must be set when rollbackCombined throws a non-ControlPlane Throwable.',
        );

        // Resume is refused on a recovery row.
        $refused = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $this->assertSame(422, $refused->status());
        $this->assertStringContainsString('recovery', (string) $refused->json('error'));
    }

    public function test_m1_receipt_write_failure_does_not_strand_terminal_commit(): void
    {
        // M1: a writeCombinedReceipt failure between leaveMaintenance and the
        // terminal commit must NOT strand the row in SMOKE_TESTING. The
        // terminal commit must still land; the journal must record a
        // receipt_write_failed note for T09 reconstruction. We inject a
        // one-shot fault at writeCombinedReceipt's AtomicFile write so the
        // PRE-terminal call fails (exercising M1's try/catch) while the
        // POST-terminal refresh still succeeds — proving the terminal commit
        // proceeds and the receipt is re-written on the happy side.
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('frontend-fixture'));
        $issued = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_CUTOVER);
        $phrase = $issued['phrase_prefix'].' '.$issued['plaintext'];
        $this->browserPost('/admin/cutover/cutover', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $this->browserPost('/admin/cutover/resume', ['update_id' => $update->id, 'phrase' => $phrase])->assertOk();
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $update->status);

        // One-shot fault: the NEXT writeCombinedReceipt call (the pre-terminal
        // refresh) throws. The post-terminal refresh is the call AFTER the
        // terminal commit and must succeed because the hook is one-shot.
        FaultInjection::arm(
            'before_write_combined_receipt',
            new ControlPlaneException('M1: simulated pre-terminal receipt write failure'),
        );
        FaultInjection::armObservation('combined_verify_window_down_absent');

        $response = $this->browserPost('/admin/cutover/resume', [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);

        // The terminal commit must still land despite the pre-terminal receipt
        // failure. Verification already passed ⇒ cutover succeeded.
        $this->assertSame(200, $response->status(), 'M1: cutover must reach COMPLETED even when the pre-terminal receipt write fails.');
        $this->assertSame(LifecycleStatus::COMPLETED, $response->json('status'));

        $update->refresh();
        $this->assertSame(LifecycleStatus::COMPLETED, $update->status);

        // Journal records the receipt-write failure for T09 reconstruction.
        $journal = $this->combinedJournal($issued['operation_id']);
        $phases = array_column($journal->entries($issued['operation_id']), 'phase');
        $this->assertContains('receipt_write_failed', $phases, 'M1: journal must record receipt_write_failed when the pre-terminal receipt write fails.');
        $this->assertContains(JournalPhase::COMPLETED, $phases, 'M1: terminal COMPLETED phase must still be appended.');

        // The post-terminal refresh succeeded (one-shot hook cleared); the
        // on-disk receipt contains the terminal phase.
        $manifest = (array) $update->manifest;
        $receiptPath = (string) ($manifest['provisional_receipt_path'] ?? '');
        $this->assertFileExists($receiptPath);
        $onDisk = json_decode((string) file_get_contents($receiptPath), true, 512, JSON_THROW_ON_ERROR);
        $this->assertContains(JournalPhase::COMPLETED, $onDisk['journal_phases'] ?? []);
    }

    public function test_append_only_audit_history_preserved(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $second = $this->issueNonceViaRoute($update->id, NonceAuthority::ACTION_ACTIVATE);
        $phrase = $second['phrase_prefix'].' '.$second['plaintext'];
        $this->activateViaRoute($update->id, $phrase);

        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $history = $manifest[NonceAuthority::HISTORY_KEY] ?? [];

        // Should have: issued, (invalidated on reissue), issued, consumed.
        $this->assertGreaterThanOrEqual(3, count($history));
        $events = array_column($history, 'event');
        $this->assertContains('issued', $events);
        $this->assertContains('invalidated', $events);
        $this->assertContains('consumed', $events);
    }

    // ---------------------------------------------------------------- HTTP route helpers

    private function registerCutoverConsumeTestRoute(): void
    {
        Route::post('/_test/cutover/consume', function (Request $request) {
            $update = SystemUpdate::query()->findOrFail((int) $request->input('update_id'));

            try {
                return (new NonceAuthority)->validateAndConsume(
                    $update,
                    NonceAuthority::ACTION_CUTOVER,
                    (string) $request->input('phrase'),
                );
            } catch (ControlPlaneException $e) {
                return response()->json(['error' => $e->getMessage()], 422);
            }
        })->middleware([
            'web',
            CutoverNonceProvenance::class.':cutover',
        ])->name('test.cutover.consume');
    }

    /**
     * @return array{operation_id: string, attestation_id: string, action: string, generation: int}
     */
    private function consumeCutoverViaTestRoute(int $updateId, string $phrase): array
    {
        $response = $this->browserPost('/_test/cutover/consume', [
            'update_id' => $updateId,
            'phrase' => $phrase,
        ]);

        if ($response->status() !== 200) {
            throw new ControlPlaneException((string) ($response->json('error') ?? 'Unknown error'));
        }

        return $response->json();
    }

    /**
     * Issue a nonce via the real HTTP route (exercises production middleware).
     *
     * @return array{plaintext: string, attestation_id: string, operation_id: string, action: string, generation: int, expires_at: string, phrase_prefix: string}
     */
    private function issueNonceViaRoute(int $updateId, string $action): array
    {
        $response = $this->browserPost('/admin/cutover/issue', [
            'update_id' => $updateId,
            'action' => $action,
        ]);

        if ($response->status() !== 200) {
            $error = $response->json('error') ?? $response->json('message') ?? 'Unknown error (HTTP '.$response->status().')';
            throw new ControlPlaneException((string) $error);
        }

        return $response->json();
    }

    /**
     * Activate via the real HTTP route. Throws ControlPlaneException on error
     * so existing try/catch assertions remain valid.
     *
     * @return array{operation_id: string, action: string, status: string}
     */
    private function activateViaRoute(int $updateId, string $phrase): array
    {
        $response = $this->browserPost('/admin/cutover/activate', [
            'update_id' => $updateId,
            'phrase' => $phrase,
        ]);

        if ($response->status() !== 200) {
            throw new ControlPlaneException($response->json('error') ?? 'Unknown error');
        }

        return $response->json();
    }

    /**
     * Rollback via the real HTTP route.
     *
     * @return array{operation_id: string, action: string, status: string}
     */
    private function rollbackViaRoute(int $updateId, string $phrase): array
    {
        $response = $this->browserPost('/admin/cutover/rollback', [
            'update_id' => $updateId,
            'phrase' => $phrase,
        ]);

        if ($response->status() !== 200) {
            throw new ControlPlaneException($response->json('error') ?? 'Unknown error');
        }

        return $response->json();
    }

    // (helper removed; route helpers throw ControlPlaneException directly)

    // stub

    // ---------------------------------------------------------------- helpers

    private function combinedJournal(string $operationId): Journal
    {
        $root = new ControlRoot($this->control, $this->paths);

        return new Journal($root, new AtomicFile);
    }

    private function cutoverUpdate(): SystemUpdate
    {
        $operationId = 'cutover-'.bin2hex(random_bytes(8));

        return $this->makeUpdate([
            'operation_id' => $operationId,
            'frontend' => [
                'commit' => str_repeat('a', 40),
                'checksum' => str_repeat('d', 64),
                'build_id' => 'frontend-cutover',
                'inventory' => ['package.json'],
            ],
            'backend' => [
                'commit' => str_repeat('b', 40),
                'checksum' => str_repeat('c', 64),
                'source_version' => '1.0.0',
                'migrates' => false,
                'rollback_safe' => true,
                'inventory' => ['artisan'],
            ],
        ], 'awaiting_cutover_nonce');
    }

    private function stageAndAwait(): SystemUpdate
    {
        config(['updater.v2.nonce.require_in_testing' => false]);
        $update = $this->makeUpdate();
        $this->actingAs($this->operator);
        $artifact = $this->buildArtifact('nonce-stage');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $update->status);

        return $update;
    }

    private function stageActivateAndAwaitRollback(): SystemUpdate
    {
        config(['updater.v2.nonce.require_in_testing' => false]);
        $update = $this->stageAndAwait();
        $this->makeOps()->activate($update->id);
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
        $update->forceFill(['status' => LifecycleStatus::AWAITING_ROLLBACK_STOP])->save();

        return $update;
    }
}
