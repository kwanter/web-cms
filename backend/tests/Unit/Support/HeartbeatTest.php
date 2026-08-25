<?php

namespace Tests\Unit\Support;

use App\Support\Heartbeat;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class HeartbeatTest extends TestCase
{
    public function test_blank_url_is_a_noop(): void
    {
        Http::fake();

        Heartbeat::ping(null);
        Heartbeat::ping('');

        Http::assertNothingSent();
    }

    public function test_ok_ping_hits_url_and_fail_ping_appends_suffix(): void
    {
        Http::fake();

        Heartbeat::ping('https://example.com/hb');
        Heartbeat::ping('https://example.com/hb/', ok: false);

        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === 'https://example.com/hb');
        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->url() === 'https://example.com/hb/fail');
    }

    public function test_unfetchable_target_never_throws(): void
    {
        Http::fake();

        // '.invalid' never resolves — SafeOutboundUrl rejects before any
        // request; the ping must swallow it, not propagate.
        Heartbeat::ping('https://heartbeat-target.invalid/hb');

        Http::assertNothingSent();
    }
}
