<?php

namespace Tests\Unit\Support;

use App\Support\QueueFailureHeartbeat;
use Illuminate\Contracts\Queue\Job;
use Illuminate\Http\Client\Request;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class QueueFailureHeartbeatTest extends TestCase
{
    public function test_fail_ping_fires_when_url_configured(): void
    {
        Config::set('backup.queue_fail_heartbeat_url', 'https://example.com/queue');
        Http::fake();

        (new QueueFailureHeartbeat)->handle(new JobFailed(
            'database',
            $this->createMock(Job::class),
            new \RuntimeException('boom'),
        ));

        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === 'https://example.com/queue/fail');
    }

    public function test_no_ping_when_url_unset(): void
    {
        Config::set('backup.queue_fail_heartbeat_url', null);
        Http::fake();

        (new QueueFailureHeartbeat)->handle(new JobFailed(
            'database',
            $this->createMock(Job::class),
            new \RuntimeException('boom'),
        ));

        Http::assertNothingSent();
    }
}
