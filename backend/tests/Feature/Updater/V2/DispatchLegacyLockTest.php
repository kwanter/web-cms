<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Jobs\RunSystemUpdate;
use App\Models\SystemUpdate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\TestCase;
use WebCms\Updater\ArtifactDownloader;
use WebCms\Updater\ArtifactVerifier;
use WebCms\Updater\GitHubReleaseClient;
use WebCms\Updater\ReleaseInstaller;
use WebCms\Updater\UpdaterException;
use WebCms\Updater\V2\ControlPlaneException;
use WebCms\Updater\V2\LifecycleStatus;
use WebCms\Updater\V2\PackageManifestValidator;
use WebCms\Updater\VersionChecker;

/**
 * Durable dispatch state, missing-row cleanup, and legacy-job vs v2 mutual
 * exclusion through the single shared mutation lock.
 */
class DispatchLegacyLockTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('disp');
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    public function test_missing_row_dispatch_releases_lock_and_throws(): void
    {
        $job = new RunSystemUpdate(999999);

        $this->expectException(\Throwable::class);
        try {
            $job->handle(
                $this->createMock(GitHubReleaseClient::class),
                app(ArtifactDownloader::class),
                app(ArtifactVerifier::class),
                app(VersionChecker::class),
                app(ReleaseInstaller::class),
                new PackageManifestValidator,
            );
        } finally {
            $lock = Cache::lock('system-update-dispatch', 5);
            $this->assertTrue($lock->get(), 'dispatch lock must be released after missing-row cleanup');
            $lock->release();
        }
    }

    public function test_duplicate_job_after_claim_does_not_reset_to_downloading(): void
    {
        $update = SystemUpdate::create([
            'version' => '6.0.0',
            'status' => LifecycleStatus::CLAIMED,
            'channel' => 'stable',
            'manifest' => [
                'package_kind' => 'combined',
                'requires_updater_protocol' => 2,
                'operation_id' => 'op-durable',
                'artifact_checksum' => 'abc',
            ],
            'checksum' => 'abc',
            'started_at' => now(),
        ]);

        $job = new RunSystemUpdate($update->id);
        $job->handle(
            $this->createMock(GitHubReleaseClient::class),
            app(ArtifactDownloader::class),
            app(ArtifactVerifier::class),
            app(VersionChecker::class),
            app(ReleaseInstaller::class),
            new PackageManifestValidator,
        );

        $update->refresh();
        $this->assertSame(LifecycleStatus::CLAIMED, $update->status);
        $m = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
        $this->assertSame('op-durable', $m['operation_id'] ?? null);
    }

    public function test_status_only_staging_without_operation_id_is_not_treated_as_durable(): void
    {
        // A crash before Phase A leaves a retryable pre-claim status with no op id.
        // The job must NOT early-return solely because status says staging.
        $update = SystemUpdate::create([
            'version' => '6.0.0',
            'status' => LifecycleStatus::STAGING_FRONTEND,
            'channel' => 'stable',
            'manifest' => [
                'package_kind' => 'combined',
                'requires_updater_protocol' => 2,
                // NO operation_id
            ],
            'checksum' => null,
            'started_at' => now(),
        ]);

        // The job will attempt download (and fail on the mock). The key assertion
        // is that it did NOT early-return as a durable operation.
        $github = new class extends GitHubReleaseClient
        {
            public function latest(): array
            {
                throw new \RuntimeException('network down after pre-claim');
            }

            public function authHeaders(): array
            {
                return [];
            }
        };

        $job = new RunSystemUpdate($update->id);
        try {
            $job->handle(
                $github,
                app(ArtifactDownloader::class),
                app(ArtifactVerifier::class),
                app(VersionChecker::class),
                app(ReleaseInstaller::class),
                new PackageManifestValidator,
            );
            $this->fail('expected network failure');
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString('network down after pre-claim', $e->getMessage());
        }

        $update->refresh();
        // Exception above proves the job attempted download instead of silent early-return.
        $this->assertNotSame('', (string) $update->status);
    }

    public function test_non_protocol2_package_is_refused_by_installer(): void
    {
        // TICKET-11: with the legacy installer removed, a non-two-phase package
        // has no install path and ReleaseInstaller::install refuses it.
        $update = SystemUpdate::create([
            'version' => '6.0.0',
            'status' => 'installing',
            'channel' => 'stable',
            'manifest' => ['version' => '6.0.0'],
            'started_at' => now(),
        ]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('not an eligible protocol-2 combined package');
        app(ReleaseInstaller::class)->install($update, '/tmp/nonexistent.tar.gz');
    }

    public function test_held_legacy_lock_blocks_v2_facade(): void
    {
        $held = Cache::lock('system-update', 30);
        $this->assertTrue($held->get());

        try {
            $this->expectException(ControlPlaneException::class);
            $update = $this->makeUpdate();
            $artifact = $this->buildArtifact('disp-stage');
            $this->makeOps()->stage($update->id, $artifact);
        } finally {
            $held->release();
        }
    }
}
