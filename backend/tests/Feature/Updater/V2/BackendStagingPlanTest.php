<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\BackendOperationPurpose;
use App\Services\Updater\V2\BackendStagingPlan;
use App\Services\Updater\V2\ControlPlaneException;
use Tests\TestCase;

class BackendStagingPlanTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['updater.v2.bootstrap.min_file_inventory' => 3]);
    }

    public function test_adapts_bootstrap_manifest_without_changing_historical_names(): void
    {
        $plan = BackendStagingPlan::fromManifest($this->bootstrapManifest());

        $this->assertSame(str_repeat('a', 40), $plan->buildId);
        $this->assertSame('1.0.0', $plan->sourceVersion);
        $this->assertSame('backend.bootstrap-stage.op-1', $plan->stageSegment('op-1'));
        $this->assertSame('backend.pre-bootstrap.op-1', $plan->snapshotSegment('op-1'));
        $this->assertSame(1, $plan->identityExtra['bootstrap_protocol']);
    }

    public function test_adapts_combined_backend_member_with_cutover_names(): void
    {
        $plan = BackendStagingPlan::fromManifest(
            $this->combinedManifest(),
            BackendOperationPurpose::CombinedCutover,
        );

        $this->assertSame(str_repeat('c', 40), $plan->buildId);
        $this->assertSame('2.0.0', $plan->sourceVersion);
        $this->assertSame('backend.cutover-stage.op-2', $plan->stageSegment('op-2'));
        $this->assertSame('backend.pre-cutover.op-2', $plan->snapshotSegment('op-2'));
        $this->assertSame('combined', $plan->identityExtra['package_kind']);
        $this->assertSame(str_repeat('c', 40), $plan->identityExtra['backend_commit']);
        $this->assertSame(str_repeat('d', 64), $plan->identityExtra['backend_checksum']);
    }

    public function test_combined_adapter_rejects_missing_backend_checksum(): void
    {
        $manifest = $this->combinedManifest();
        unset($manifest['backend']['checksum']);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('backend.checksum must be a non-empty string');
        BackendStagingPlan::fromManifest(
            $manifest,
            BackendOperationPurpose::CombinedCutover,
        );
    }

    public function test_combined_manifest_with_default_bootstrap_purpose_fails_closed(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('Bootstrap manifest missing required field');
        BackendStagingPlan::fromManifest($this->combinedManifest());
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
