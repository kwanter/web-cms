<?php

namespace Tests\Unit\Services\Integrations;

use App\Enums\IntegrationRunStatus;
use App\Models\IntegrationRun;
use App\Services\Integrations\IntegrationRunCoordinator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

final class IntegrationRunCoordinatorTest extends TestCase
{
    use RefreshDatabase;

    private IntegrationRunCoordinator $coordinator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->coordinator = new IntegrationRunCoordinator;
    }

    public function test_run_records_success_with_item_count(): void
    {
        $count = $this->coordinator->run('rss', 'https://example.com/feed.xml', fn (): int => 7);

        $this->assertSame(7, $count);

        $run = IntegrationRun::query()->sole();
        $this->assertSame('rss', $run->integration_name);
        $this->assertSame('https://example.com/feed.xml', $run->source);
        $this->assertSame(IntegrationRunStatus::Success, $run->status);
        $this->assertSame(7, $run->items_synced);
        $this->assertNotNull($run->finished_at);
    }

    public function test_run_records_failure_and_rethrows(): void
    {
        try {
            $this->coordinator->run('youtube', 'https://example.com/feed.xml', function (): never {
                throw new \RuntimeException('feed exploded');
            });
            $this->fail('Expected exception was not thrown.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('feed exploded', $exception->getMessage());
        }

        $run = IntegrationRun::query()->sole();
        $this->assertSame(IntegrationRunStatus::Failed, $run->status);
        $this->assertSame('feed exploded', $run->error_message);
        $this->assertNotNull($run->finished_at);
    }

    public function test_fail_logs_a_warning_with_run_context(): void
    {
        Log::spy();

        $run = $this->coordinator->start('rss', 'https://example.com/feed.xml');
        $this->coordinator->fail($run, 'feed exploded');

        Log::shouldHaveReceived('warning')->once()->withArgs(
            fn (string $message, array $context): bool => $message === 'Integration sync failed.'
                && $context['integration'] === 'rss'
                && $context['run_id'] === $run->getKey()
                && $context['error'] === 'feed exploded'
        );
    }

    public function test_start_writes_running_row_with_optional_meta(): void
    {
        $run = $this->coordinator->start('sipp', 'https://example.com/sipp', ['operation' => 'rolling_window']);

        $this->assertSame(IntegrationRunStatus::Running, $run->status);
        $this->assertSame('rolling_window', $run->meta_json['operation']);
        $this->assertNotNull($run->started_at);
        $this->assertNull($run->finished_at);
    }

    public function test_succeed_with_meta_persists_meta_json(): void
    {
        $run = $this->coordinator->start('sipp', 'https://example.com/sipp');

        $this->coordinator->succeed($run, 3, ['outcome' => 'recognized_with_rows', 'can_reconcile' => true]);

        $run->refresh();
        $this->assertSame(IntegrationRunStatus::Success, $run->status);
        $this->assertSame(3, $run->items_synced);
        $this->assertSame('recognized_with_rows', $run->meta_json['outcome']);
        $this->assertTrue($run->meta_json['can_reconcile']);
    }

    public function test_partial_and_fail_terminal_states(): void
    {
        $partial = $this->coordinator->start('sipp', 'https://a.example');
        $this->coordinator->partial($partial, 5);
        $partial->refresh();
        $this->assertSame(IntegrationRunStatus::Partial, $partial->status);
        $this->assertSame(5, $partial->items_synced);

        $failed = $this->coordinator->start('sipp', 'https://b.example');
        $this->coordinator->fail($failed, 'boom', 2);
        $failed->refresh();
        $this->assertSame(IntegrationRunStatus::Failed, $failed->status);
        $this->assertSame(2, $failed->items_synced);
        $this->assertSame('boom', $failed->error_message);
    }
}
