<?php

namespace Tests\Feature;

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
        $this->assertSame('failed', $stale->status);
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
        $this->assertSame('running', $fresh->status);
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
        $this->assertSame('running', $other->status);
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
        $this->assertSame('failed', $stale->status);
    }

    public function test_sipp_status_endpoint_auto_finalizes_a_stale_running_run(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);

        $this->actingAs($admin)
            ->getJson('/api/v1/admin/sipp-schedules/status')
            ->assertOk()
            ->assertJsonPath('data.status', 'failed');

        $this->assertSame(
            'failed',
            IntegrationRun::query()->orderByDesc('id')->first()->status,
        );
    }
}
