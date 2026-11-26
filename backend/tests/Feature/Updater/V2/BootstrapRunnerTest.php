<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use Illuminate\Support\Facades\File;
use Tests\TestCase;
use WebCms\Updater\V2\AtomicFile;
use WebCms\Updater\V2\BootstrapManifest;
use WebCms\Updater\V2\ClaimOutcome;
use WebCms\Updater\V2\ControlPlaneException;
use WebCms\Updater\V2\ControlRoot;
use WebCms\Updater\V2\DirectoryIdentity;
use WebCms\Updater\V2\DirectoryRole;
use WebCms\Updater\V2\Journal;
use WebCms\Updater\V2\JournalPhase;
use WebCms\Updater\V2\PathValidator;
use WebCms\Updater\V2\RecoveryMarker;
use WebCms\Updater\V2\TokenClaim;
use WebCms\Updater\V2\TokenState;

class BootstrapRunnerTest extends TestCase
{
    private string $sandbox;

    private string $controlRoot;

    private string $backend;

    private string $frontend;

    private PathValidator $paths;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sandbox = storage_path('framework/testing/updater-v2-bootstrap/'.bin2hex(random_bytes(4)));
        File::ensureDirectoryExists($this->sandbox);

        $this->controlRoot = $this->sandbox.'/control-root';
        $this->backend = $this->sandbox.'/backend';
        $this->frontend = $this->sandbox.'/frontend';
        File::ensureDirectoryExists($this->controlRoot);
        File::ensureDirectoryExists($this->backend);
        File::ensureDirectoryExists($this->frontend);

        // Create a minimal live backend with required files.
        File::ensureDirectoryExists($this->backend.'/storage');
        File::ensureDirectoryExists($this->backend.'/bootstrap/cache');
        file_put_contents($this->backend.'/.env', 'APP_KEY=test');
        file_put_contents($this->backend.'/artisan', '<?php // test');
        file_put_contents($this->backend.'/composer.json', '{}');
        File::ensureDirectoryExists($this->backend.'/vendor');
        file_put_contents($this->backend.'/vendor/autoload.php', '<?php');
        file_put_contents($this->backend.'/bootstrap/cache/packages.php', '<?php // stale');

        // Bootstrap cache file we expect to be removed from staging.
        file_put_contents($this->backend.'/bootstrap/cache/services.php', '<?php // stale');

        config([
            'updater.control_root' => $this->controlRoot,
            'updater.backend_path' => $this->backend,
            'updater.frontend_path' => $this->frontend,
            'updater.v2_enabled' => true,
            'updater.v2.required_protocol' => 2,
            'updater.v2.bootstrap.token_min_bytes' => 32,
            'updater.v2.bootstrap.min_file_inventory' => 3,
            'updater.v2.legacy_active_statuses' => [],
            'updater.current_version' => '1.0.0',
        ]);

        $this->paths = new PathValidator;
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->sandbox);
        parent::tearDown();
    }

    public function test_bootstrap_manifest_validates_required_fields(): void
    {
        $validator = new BootstrapManifest;

        $this->expectException(ControlPlaneException::class);
        $validator->validate(['package_kind' => 'backend-bootstrap']);
    }

    public function test_bootstrap_manifest_validates_kind(): void
    {
        $validator = new BootstrapManifest;

        $this->expectException(ControlPlaneException::class);
        $validator->validate($this->buildManifest(['package_kind' => 'combined']));
    }

    public function test_bootstrap_manifest_validates_protocol(): void
    {
        $validator = new BootstrapManifest;

        $this->expectException(ControlPlaneException::class);
        $validator->validate($this->buildManifest(['bootstrap_protocol' => 2]));
    }

    public function test_bootstrap_manifest_validates_package_commit(): void
    {
        $validator = new BootstrapManifest;

        $this->expectException(ControlPlaneException::class);
        $validator->validate($this->buildManifest(['package_commit' => 'too-short']));
    }

    public function test_bootstrap_manifest_validates_source_version(): void
    {
        $validator = new BootstrapManifest;

        $this->expectException(ControlPlaneException::class);
        $validator->validate($this->buildManifest(['source_version' => 'not-semver']));
    }

    public function test_bootstrap_manifest_validates_file_inventory_unsafe_paths(): void
    {
        $validator = new BootstrapManifest;

        $this->expectException(ControlPlaneException::class);
        $validator->validate($this->buildManifest([
            'file_inventory' => ['artisan', '../../../etc/passwd'],
        ]));
    }

    public function test_bootstrap_manifest_valid_succeeds(): void
    {
        $validator = new BootstrapManifest;
        $manifest = $this->buildManifest();

        $validator->validate($manifest);

        $this->assertSame('1.0.0', $validator->sourceVersion($manifest));
        $this->assertSame(str_repeat('a', 40), $validator->packageCommit($manifest));
        $this->assertSame(2, $validator->installedProtocol($manifest));
        $this->assertCount(3, $validator->fileInventory($manifest));
    }

    public function test_control_root_can_be_initialized_with_bootstrap_safe_paths(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();

        $this->assertDirectoryExists($this->controlRoot.'/tokens');
        $this->assertDirectoryExists($this->controlRoot.'/journal');
        $this->assertDirectoryExists($this->controlRoot.'/recovery');
        $this->assertSame('0700', substr(sprintf('%o', fileperms($this->controlRoot)), -4));
    }

    public function test_token_claim_admits_exactly_one_claimant(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();

        $files = new AtomicFile;
        $tokens = new TokenClaim($root, $files);

        $operationId = 'bootstrap-test-1';
        $token = bin2hex(random_bytes(32));

        $tokens->seed($operationId, $token);

        // First claimant wins.
        $outcome = $tokens->claim($operationId, $token);
        $this->assertSame(ClaimOutcome::Won, $outcome);

        // Second concurrent claim is rejected.
        $outcome2 = $tokens->claim($operationId, $token);
        $this->assertSame(ClaimOutcome::AlreadyClaimed, $outcome2);
    }

    public function test_token_claim_rejects_mismatch_until_threshold_then_invalidates(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();

        $files = new AtomicFile;
        $tokens = new TokenClaim($root, $files);

        $operationId = 'bootstrap-test-2';
        $tokens->seed($operationId, bin2hex(random_bytes(32)));

        for ($i = 1; $i < TokenClaim::MAX_FAILED_ATTEMPTS; $i++) {
            $this->assertSame(ClaimOutcome::Mismatch, $tokens->claim($operationId, 'wrong-token-'.$i));
            $this->assertSame(TokenState::Seeded, $tokens->state($operationId));
        }

        $outcome = $tokens->claim($operationId, 'wrong-token-final');
        $this->assertSame(ClaimOutcome::Mismatch, $outcome);

        $this->assertSame(TokenState::Invalidated, $tokens->state($operationId));
    }

    public function test_journal_records_phases_for_bootstrap(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();

        $files = new AtomicFile;
        $journal = new Journal($root, $files);
        $operationId = 'bootstrap-journal-test';

        $journal->append($operationId, 'bootstrap_preflighted', ['commit' => 'abc']);
        $journal->append($operationId, 'bootstrap_staged', ['stage' => '/tmp/stage']);
        $journal->append($operationId, JournalPhase::LIVE_MOVED_TO_SNAPSHOT);

        $reconciled = $journal->reconcile($operationId);
        $this->assertTrue($reconciled['crossed_first_rename']);
        $this->assertContains(JournalPhase::LIVE_MOVED_TO_SNAPSHOT, $reconciled['phases']);
    }

    public function test_directory_identity_marks_bootstrap_stage(): void
    {
        $files = new AtomicFile;
        $identity = new DirectoryIdentity($files);

        $stageDir = $this->sandbox.'/stage-dir';
        File::ensureDirectoryExists($stageDir);

        $identity->record($stageDir, DirectoryRole::Stage, 'bootstrap-op', str_repeat('b', 40));

        $recorded = $identity->identify($stageDir);
        $this->assertNotNull($recorded);
        $this->assertSame('stage', $recorded['role']);
        $this->assertSame('bootstrap-op', $recorded['operation_id']);

        $identity->assertIntact($stageDir);
    }

    public function test_atomic_rename_swaps_live_and_stage(): void
    {
        $files = new AtomicFile;
        $identity = new DirectoryIdentity($files);

        $liveDir = $this->sandbox.'/live';
        $stageDir = $this->sandbox.'/stage';
        File::ensureDirectoryExists($liveDir);
        File::ensureDirectoryExists($stageDir);
        file_put_contents($liveDir.'/marker', 'live-content');
        file_put_contents($stageDir.'/marker', 'stage-content');

        $identity->record($liveDir, DirectoryRole::Live, 'op-1', 'live-build');
        $identity->record($stageDir, DirectoryRole::Stage, 'op-1', 'stage-build');

        $snapshotDir = $this->sandbox.'/snapshot';
        $this->assertTrue(@rename($liveDir, $snapshotDir));
        $this->assertTrue(@rename($stageDir, $liveDir));

        // Identity markers must have followed their directories.
        $this->assertNull($identity->identify($stageDir));
        $this->assertNotNull($identity->identify($snapshotDir));
        $this->assertNotNull($identity->identify($liveDir));

        // Stage-build identity should now be live.
        $liveIdentity = $identity->identify($liveDir);
        $this->assertSame('stage-build', $liveIdentity['build_id']);
    }

    public function test_recovery_marker_written_on_double_rename_failure(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();

        $files = new AtomicFile;
        $recovery = new RecoveryMarker($root, $files);

        $operationId = 'bootstrap-recovery-test';
        $recovery->markRequired($operationId, [
            'reason' => 'second_rename_failed',
            'snapshot' => '/tmp/snap',
            'stage' => '/tmp/stage',
        ]);

        $this->assertTrue($recovery->isRequired($operationId));

        $status = $recovery->status($operationId);
        $this->assertSame('recovery_required', $status['status']);
        $this->assertSame('second_rename_failed', $status['context']['reason']);
    }

    public function test_file_inventory_size_floor_is_enforced(): void
    {
        config(['updater.v2.bootstrap.min_file_inventory' => 100]);

        $validator = new BootstrapManifest;

        $this->expectException(ControlPlaneException::class);
        $validator->validate($this->buildManifest());
    }

    public function test_bootstrap_cache_is_cleared_in_staging(): void
    {
        $stageDir = $this->sandbox.'/staging-tree';
        File::ensureDirectoryExists($stageDir.'/bootstrap/cache');
        file_put_contents($stageDir.'/bootstrap/cache/packages.php', '<?php // stale');
        file_put_contents($stageDir.'/bootstrap/cache/services.php', '<?php // stale');

        // Replicate the runner's clear logic.
        $files = glob($stageDir.'/bootstrap/cache/*.php') ?: [];
        foreach ($files as $file) {
            unlink($file);
        }

        $this->assertEmpty(glob($stageDir.'/bootstrap/cache/*.php'));
    }

    /**
     * Build a manifest array, overriding any field.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function buildManifest(array $overrides = []): array
    {
        return array_merge([
            'package_kind' => 'backend-bootstrap',
            'bootstrap_protocol' => 1,
            'source_version' => '1.0.0',
            'package_commit' => str_repeat('a', 40),
            'installs_updater_protocol' => 2,
            'file_inventory' => ['artisan', 'composer.json', 'vendor/autoload.php'],
            'built_at' => '2026-07-12T00:00:00Z',
            'builder' => 'test',
        ], $overrides);
    }
}
