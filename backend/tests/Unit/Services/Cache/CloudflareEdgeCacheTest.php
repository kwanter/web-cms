<?php

declare(strict_types=1);

namespace Tests\Unit\Services\Cache;

use App\Services\Cache\CloudflareEdgeCache;
use App\Services\Cache\PublicCacheInvalidator;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Edge purge must be safe to call on every public write: no credentials means
 * no request, a Cloudflare outage must never fail a CMS save, a burst of writes
 * must collapse into one purge, and a rolled-back transaction must not purge.
 */
class CloudflareEdgeCacheTest extends TestCase
{
    private const ZONE = 'zone-under-test';

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        config([
            'services.cloudflare.zone_id' => self::ZONE,
            'services.cloudflare.api_token' => 'test-token',
            'services.cloudflare.enabled' => true,
        ]);
    }

    public function test_it_sends_no_request_without_credentials(): void
    {
        Http::fake();
        config([
            'services.cloudflare.zone_id' => null,
            'services.cloudflare.api_token' => null,
        ]);

        app(CloudflareEdgeCache::class)->purge();

        Http::assertNothingSent();
    }

    public function test_it_purges_the_whole_zone(): void
    {
        Http::fake(['*' => Http::response(['success' => true], 200)]);

        app(CloudflareEdgeCache::class)->purge();

        Http::assertSent(function ($request): bool {
            return $request->method() === 'POST'
                && $request->url() === 'https://api.cloudflare.com/client/v4/zones/'.self::ZONE.'/purge_cache'
                && $request->hasHeader('Authorization', 'Bearer test-token')
                && $request->data() === ['purge_everything' => true];
        });
    }

    public function test_a_rejected_purge_does_not_throw_and_is_throttled(): void
    {
        Http::fake(['*' => Http::response(['success' => false, 'errors' => [['code' => 10000]]], 403)]);

        $purger = app(CloudflareEdgeCache::class);
        $purger->purge();
        $purger->purge();

        // A bad token must not turn every following save into a fresh attempt.
        Http::assertSentCount(1);
    }

    public function test_a_transport_failure_does_not_throw_and_is_throttled(): void
    {
        $attempt = 0;
        Http::fake(function () use (&$attempt) {
            $attempt++;

            if ($attempt === 1) {
                throw new ConnectionException('cloudflare unreachable');
            }

            return Http::response(['success' => true], 200);
        });

        $purger = app(CloudflareEdgeCache::class);
        $purger->purge();
        $purger->purge();

        // The retry inside the window was throttled, so nothing was recorded:
        // the throwing attempt is not recorded by the fake either.
        Http::assertSentCount(0);
    }

    public function test_a_200_with_success_false_is_treated_as_a_rejection(): void
    {
        Http::fake(['*' => Http::response(['success' => false], 200)]);

        $purger = app(CloudflareEdgeCache::class);
        $purger->purge();
        $purger->purge();

        Http::assertSentCount(1);
    }

    public function test_it_can_be_disabled_by_configuration(): void
    {
        Http::fake();
        config(['services.cloudflare.enabled' => false]);

        app(CloudflareEdgeCache::class)->purge();

        Http::assertNothingSent();
    }

    public function test_a_burst_of_writes_purges_once(): void
    {
        Http::fake(['*' => Http::response(['success' => true], 200)]);

        $purger = app(CloudflareEdgeCache::class);
        $purger->purge();
        $purger->purge();
        $purger->purge();

        Http::assertSentCount(1);
    }

    public function test_the_debounce_window_expires(): void
    {
        Http::fake(['*' => Http::response(['success' => true], 200)]);

        $purger = app(CloudflareEdgeCache::class);
        $purger->purge();

        $this->travel(16)->seconds();
        $purger->purge();

        Http::assertSentCount(2);
    }

    public function test_a_200_without_success_true_counts_as_a_rejection(): void
    {
        Http::fake(['*' => Http::response('<html>interstitial</html>', 200)]);

        $purger = app(CloudflareEdgeCache::class);
        $purger->purge();
        $purger->purge();

        Http::assertSentCount(1);
    }

    public function test_the_purge_waits_for_the_transaction_to_commit(): void
    {
        Http::fake(['*' => Http::response(['success' => true], 200)]);

        DB::beginTransaction();
        app(CloudflareEdgeCache::class)->purge();
        Http::assertNothingSent();

        DB::commit();

        Http::assertSentCount(1);
    }

    public function test_a_rolled_back_transaction_does_not_purge(): void
    {
        Http::fake(['*' => Http::response(['success' => true], 200)]);

        DB::beginTransaction();
        app(CloudflareEdgeCache::class)->purge();
        DB::rollBack();

        Http::assertNothingSent();
    }

    public function test_the_public_cache_invalidator_purges_the_edge(): void
    {
        Http::fake(['*' => Http::response(['success' => true], 200)]);

        app(PublicCacheInvalidator::class)->invalidate();

        Http::assertSentCount(1);
    }
}
