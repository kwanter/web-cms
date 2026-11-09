<?php

namespace Tests\Feature;

use App\Enums\IntegrationRunStatus;
use App\Models\IntegrationRun;
use App\Models\User;
use App\Services\Integrations\IntegrationRunCoordinator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class IntegrationRunCoordinatorTest extends TestCase
{
    use RefreshDatabase;

    public function test_finalizes_stale_running_runs_as_failed(): void
    {
        $stale = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);

        $finalized = app(IntegrationRunCoordinator::class)->finalizeStaleRuns('sipp');

        $this->assertSame(1, $finalized);
        $stale->refresh();
        $this->assertSame(IntegrationRunStatus::Failed, $stale->status);
        $this->assertNotNull($stale->finished_at);
        $this->assertStringContainsString('auto-finalized', (string) $stale->error_message);
    }

    public function test_leaves_fresh_running_runs_alone(): void
    {
        $fresh = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(10),
        ]);

        app(IntegrationRunCoordinator::class)->finalizeStaleRuns('sipp');

        $fresh->refresh();
        $this->assertSame(IntegrationRunStatus::Running, $fresh->status);
    }

    public function test_only_touches_the_requested_integration(): void
    {
        $other = IntegrationRun::query()->create([
            'integration_name' => 'youtube',
            'source' => 'https://1.1.1.1/feed',
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);

        app(IntegrationRunCoordinator::class)->finalizeStaleRuns('sipp');

        $other->refresh();
        $this->assertSame(IntegrationRunStatus::Running, $other->status);
    }

    public function test_start_sweeps_stale_runs_for_the_same_integration(): void
    {
        $stale = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);

        app(IntegrationRunCoordinator::class)->start('sipp', 'https://1.1.1.1/sipp');

        $stale->refresh();
        $this->assertSame(IntegrationRunStatus::Failed, $stale->status);
    }

    /**
     * Admin GET requests are read-only (Ticket-005): the SIPP status endpoint
     * reports the latest run, it never reconciles dead runs. The
     * reconciliation lives on the sync/start path, which
     * test_start_sweeps_stale_runs_for_the_same_integration() pins.
     */
    public function test_sipp_status_endpoint_does_not_finalize_stale_running_runs(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $stale = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);

        $fresh = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(10),
        ]);

        $staleBefore = $this->snapshot($stale->refresh());
        $freshBefore = $this->snapshot($fresh->refresh());

        $this->actingAs($admin)
            ->getJson('/api/v1/admin/sipp-schedules/status')
            ->assertOk()
            ->assertJsonPath('data.id', $fresh->getKey())
            ->assertJsonPath('data.integration_name', 'sipp')
            ->assertJsonPath('data.status', 'running')
            ->assertJsonPath('stats.total', 0)
            ->assertJsonPath('stats.active', 0);

        // Read-only contract: not a single persisted field of the stale run
        // (nor of the fresh one) may change because a status was read.
        $this->assertSame(
            $staleBefore,
            $this->snapshot($stale->refresh()),
            'The status GET must not finalize the stale run.',
        );
        $this->assertSame(
            $freshBefore,
            $this->snapshot($fresh->refresh()),
            'The status GET must not touch the fresh run.',
        );
        $this->assertSame(
            2,
            IntegrationRun::query()->count(),
            'The status GET must not create integration run rows.',
        );
    }

    /**
     * The persisted state of a run row, field by field.
     *
     * @return array<string, mixed>
     */
    private function snapshot(IntegrationRun $run): array
    {
        return $run->getAttributes();
    }
}
