<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\ReleaseInstaller;
use App\Services\Updater\RollbackManager;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\FrontendOperationService;
use App\Services\Updater\V2\LifecycleStatus;
use Illuminate\Foundation\Testing\RefreshDatabase;
use ReflectionClass;
use ReflectionMethod;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\TestCase;

/**
 * Reflection proves final facade surface, no public arbitrary rename, no
 * process-depth bypass, and no Authority class or raw mutation surface for callers.
 */
class VisibilityBoundaryTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('vis');
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    public function test_frontend_operation_service_is_final_and_not_inherited(): void
    {
        $ref = new ReflectionClass(FrontendOperationService::class);
        $this->assertTrue($ref->isFinal());
        $this->assertFalse($ref->isAbstract());
    }

    public function test_release_installer_is_final(): void
    {
        $this->assertTrue((new ReflectionClass(ReleaseInstaller::class))->isFinal());
    }

    public function test_rollback_manager_is_final_and_has_no_depth_bypass(): void
    {
        $ref = new ReflectionClass(RollbackManager::class);
        $this->assertTrue($ref->isFinal());

        $public = array_map(
            static fn (ReflectionMethod $m): string => $m->getName(),
            $ref->getMethods(ReflectionMethod::IS_PUBLIC),
        );
        foreach (['enterLegacyLockScope', 'leaveLegacyLockScope', 'legacyLockDepth', 'resetLegacyLockScopeForTesting', 'withLegacyUpdateLock'] as $forbidden) {
            $this->assertNotContains($forbidden, $public, "{$forbidden} must not be public on RollbackManager");
        }
    }

    public function test_deleted_mutation_abstractions_no_longer_exist(): void
    {
        $base = app_path('Services/Updater/V2');
        $this->assertFileDoesNotExist($base.'/FrontendOperationEngine.php');
        $this->assertFileDoesNotExist($base.'/MutationCapability.php');
        $this->assertFileDoesNotExist($base.'/LockOrderCoordinator.php');
        $this->assertFileDoesNotExist($base.'/FrontendCutover.php');
        $this->assertFileDoesNotExist($base.'/FrontendStager.php');
    }

    public function test_facade_exposes_only_public_lifecycle_operations(): void
    {
        $public = array_values(array_filter(
            array_map(
                static fn (ReflectionMethod $m): string => $m->getName(),
                (new ReflectionClass(FrontendOperationService::class))->getMethods(ReflectionMethod::IS_PUBLIC),
            ),
            static fn (string $name): bool => ! str_starts_with($name, '__'),
        ));

        sort($public);
        $this->assertSame(
            ['activate', 'activateWithNonce', 'cutoverWithNonce', 'fromConfig', 'issueNonce', 'reconcile', 'resumeWithClaim', 'rollback', 'rollbackWithNonce', 'stage', 'verifyStart'],
            $public,
            'FrontendOperationService must expose only the lifecycle operations',
        );
    }

    public function test_facade_has_no_public_or_protected_lock_or_mutation_primitives(): void
    {
        $ref = new ReflectionClass(FrontendOperationService::class);
        $forbidden = [
            'acquireMutationLocks', 'acquire', 'phaseAClaim', 'phaseBMutate',
            'withSystemUpdate', 'commitRow', 'mintCapability', 'performPairedRename',
            'compensate', 'extractStage', 'performActivation', 'performRollback',
            'claimStageTuple', 'withMutationLock', 'atomicRename',
        ];

        foreach ($ref->getMethods() as $method) {
            if (in_array($method->getName(), $forbidden, true)) {
                $this->assertTrue(
                    $method->isPrivate(),
                    "{$method->getName()} must be private on the final facade",
                );
            }
        }
    }

    public function test_fault_injection_has_no_public_rename(): void
    {
        $public = array_map(
            static fn (ReflectionMethod $m): string => $m->getName(),
            (new ReflectionClass(FaultInjection::class))->getMethods(ReflectionMethod::IS_PUBLIC),
        );
        $this->assertNotContains('rename', $public, 'FaultInjection must not expose public arbitrary rename');
        $this->assertContains('arm', $public);
        $this->assertContains('maybeThrow', $public);
        $this->assertContains('renameCount', $public);
    }

    public function test_only_facade_public_api_mutates_live_via_stage_activate(): void
    {
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('stage-build-api');
        $this->makeOps()->stage($update->id, $artifact);
        $this->makeOps()->activate($update->id);
        $update->refresh();

        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_START, $update->status);
        $this->assertSame('stage-build-api', trim((string) file_get_contents($this->liveFrontend.'/BUILD_ID')));
    }
}
