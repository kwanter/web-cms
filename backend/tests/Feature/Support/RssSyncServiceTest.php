<?php

namespace Tests\Feature\Support;

use App\Services\Integrations\RssSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

/**
 * SSRF hardening for the RSS integration (AUD-02, AUD-04): private/internal
 * hosts are rejected before any request, and redirects are never followed.
 */
class RssSyncServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_rejects_private_host_before_any_request(): void
    {
        Http::fake();

        $this->expectException(InvalidArgumentException::class);

        (new RssSyncService)->sync(['malicious' => 'http://192.168.1.5/feed']);

        Http::assertNothingSent();
    }

    public function test_rejects_loopback_host_before_any_request(): void
    {
        Http::fake();

        $this->expectException(InvalidArgumentException::class);

        (new RssSyncService)->sync(['malicious' => 'http://127.0.0.1:8000/feed']);

        Http::assertNothingSent();
    }

    public function test_does_not_follow_redirects(): void
    {
        Http::fake([
            'https://1.1.1.1/feed' => Http::response('', 302, ['Location' => 'http://10.0.0.1/internal']),
        ]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('redirects are not allowed');

        (new RssSyncService)->sync(['feed' => 'https://1.1.1.1/feed']);
    }

    public function test_syncs_valid_public_feed(): void
    {
        Http::fake([
            'https://1.1.1.1/feed' => Http::response(
                '<?xml version="1.0"?><rss version="2.0"><channel><item><guid>g1</guid><title>T1</title><link>https://1.1.1.1/a</link></item></channel></rss>',
                200,
                ['Content-Type' => 'application/xml']
            ),
        ]);

        $count = (new RssSyncService)->sync(['feed' => 'https://1.1.1.1/feed']);

        $this->assertSame(1, $count);
        $this->assertDatabaseHas('rss_items', [
            'guid' => 'rss:'.hash('sha256', 'https://1.1.1.1/feed').':'.sha1('g1'),
            'title' => 'T1',
        ]);
        $this->assertDatabaseHas('integration_runs', [
            'integration_name' => 'rss',
            'status' => 'success',
        ]);

        Http::assertSent(fn (Request $request) => $request->url() === 'https://1.1.1.1/feed');
    }

    public function test_isolates_colliding_and_empty_guids_across_xml_sources(): void
    {
        Http::fake([
            'https://1.1.1.1/feed-a' => Http::response(
                '<?xml version="1.0"?><rss version="2.0"><channel><item><guid>shared-1</guid><title>Source A Item</title><link>https://1.1.1.1/a/1</link></item><item><guid></guid><title>Source A Empty Guid</title><link>https://1.1.1.1/a/empty</link></item></channel></rss>',
                200,
                ['Content-Type' => 'application/xml']
            ),
            'https://1.1.1.1/feed-b' => Http::response(
                '<?xml version="1.0"?><rss version="2.0"><channel><item><guid>shared-1</guid><title>Source B Item</title><link>https://1.1.1.1/b/1</link></item><item><guid></guid><title>Source B Empty Guid</title><link>https://1.1.1.1/b/empty</link></item></channel></rss>',
                200,
                ['Content-Type' => 'application/xml']
            ),
        ]);

        $count = (new RssSyncService)->sync([
            'Source A' => 'https://1.1.1.1/feed-a',
            'Source B' => 'https://1.1.1.1/feed-b',
        ]);

        $this->assertSame(4, $count);
        $this->assertDatabaseHas('rss_items', ['source_name' => 'Source A', 'title' => 'Source A Item']);
        $this->assertDatabaseHas('rss_items', ['source_name' => 'Source B', 'title' => 'Source B Item']);
        $this->assertDatabaseHas('rss_items', ['source_name' => 'Source A', 'title' => 'Source A Empty Guid']);
        $this->assertDatabaseHas('rss_items', ['source_name' => 'Source B', 'title' => 'Source B Empty Guid']);
    }
}
