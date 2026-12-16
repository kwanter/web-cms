<?php

namespace Tests\Feature\Support;

use App\Services\Integrations\RssSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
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

    public function test_each_feed_host_has_an_independent_fallback_setting(): void
    {
        $this->assertSame([
            'rss.pt-yogyakarta.go.id',
            'badilum.mahkamahagung.go.id',
            'pt-samarinda.go.id',
        ], array_keys(config('services.rss.dns_fallback')));
    }

    public function test_failed_source_does_not_block_later_writes_or_cache_invalidation(): void
    {
        Cache::put('homepage:payload', 'stale');
        Http::fake([
            'https://1.1.1.1/feed' => Http::response('<rss><channel><item><title>Later</title></item></channel></rss>'),
        ]);

        try {
            (new RssSyncService)->sync([
                'Blocked' => 'https://127.0.0.1/feed',
                'Healthy' => 'https://1.1.1.1/feed',
            ]);
            $this->fail('The batch must report the source failure to the scheduler.');
        } catch (InvalidArgumentException $e) {
            $this->assertStringContainsString('privat/internal', $e->getMessage());
        }

        $this->assertDatabaseHas('integration_runs', ['source' => 'https://127.0.0.1/feed', 'status' => 'failed']);
        $this->assertDatabaseHas('integration_runs', ['source' => 'https://1.1.1.1/feed', 'status' => 'success']);
        $this->assertDatabaseHas('rss_items', ['title' => 'Later']);
        $this->assertFalse(Cache::has('homepage:payload'));
        Http::assertSentCount(1);
    }

    public function test_unresolved_rss_host_uses_only_its_configured_public_ips(): void
    {
        $url = 'https://feed.invalid/?mari';
        config(['services.rss.dns_fallback' => ['feed.invalid' => '104.21.49.108, 172.67.189.193']]);
        Http::fake(function (Request $request, array $options) use ($url) {
            $this->assertSame($url, $request->url());
            $this->assertSame(['feed.invalid:443:104.21.49.108,172.67.189.193'], $options['curl'][CURLOPT_RESOLVE]);
            $this->assertFalse($options['allow_redirects']);
            $this->assertTrue($options['verify']);

            return Http::response('<rss><channel><item><title>Recovered</title></item></channel></rss>');
        });

        $this->assertSame(1, (new RssSyncService)->sync(['MA' => $url]));
        $this->assertDatabaseHas('rss_items', ['source_url' => $url, 'title' => 'Recovered']);
    }

    public function test_fallback_rejects_untrusted_origins_and_unsafe_ip_lists(): void
    {
        Http::fake();
        foreach ([
            ['https://other.invalid/', '1.1.1.1'],
            ['http://feed.invalid/', '1.1.1.1'],
            ['https://feed.invalid:8443/', '1.1.1.1'],
            ['https://feed.invalid/', '1.1.1.1,127.0.0.1'],
            ['https://feed.invalid/', '10.0.0.1'],
            ['https://feed.invalid/', '1.1.1.1,invalid'],
            ['https://feed.invalid/', ''],
        ] as [$url, $ips]) {
            config(['services.rss.dns_fallback' => ['feed.invalid' => $ips]]);
            try {
                (new RssSyncService)->sync(['MA' => $url]);
                $this->fail("Unexpected fallback for {$url}");
            } catch (InvalidArgumentException) {
                Http::assertNothingSent();
            }
        }
    }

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
