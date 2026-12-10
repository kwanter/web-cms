<?php

declare(strict_types=1);

namespace Tests\Unit\Services\Cache;

use App\Services\Cache\FrontendRevalidator;
use App\Services\Cache\PublicCacheInvalidator;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Laravel's own cache flush and the Cloudflare purge do not touch the Next
 * data cache or the ISR route cache, so a publish needs one call into the
 * frontend. Like the purge it must never fail a save, must not run inside an
 * open transaction, and must not fire on every row of a bulk import.
 */
class FrontendRevalidatorTest extends TestCase
{
    private const URL = 'https://frontend.test/api/revalidate';

    private const SECRET = 'revalidate-secret-under-test';

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        config([
            'services.frontend.revalidate_url' => self::URL,
            'services.frontend.revalidate_secret' => self::SECRET,
        ]);
    }

    public function test_it_sends_no_request_without_configuration(): void
    {
        Http::fake();
        config([
            'services.frontend.revalidate_url' => null,
            'services.frontend.revalidate_secret' => null,
        ]);

        app(FrontendRevalidator::class)->flush();

        Http::assertNothingSent();
    }

    public function test_it_sends_no_request_with_a_url_but_no_secret(): void
    {
        Http::fake();
        config(['services.frontend.revalidate_secret' => '']);

        app(FrontendRevalidator::class)->flush();

        Http::assertNothingSent();
    }

    public function test_it_posts_the_secret_to_the_frontend(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        app(FrontendRevalidator::class)->flush();

        Http::assertSent(function ($request): bool {
            return $request->method() === 'POST'
                && $request->url() === self::URL
                && $request->hasHeader('x-revalidate-secret', self::SECRET);
        });
    }

    public function test_a_rejected_revalidate_does_not_throw_and_a_later_call_still_sends(): void
    {
        Http::fake(['*' => Http::response(['ok' => false], 401)]);

        $revalidator = app(FrontendRevalidator::class);
        $revalidator->flush();
        $revalidator->flush();

        // Every write must be announced: a swallowed call would leave the last
        // save stale until the fallback window.
        Http::assertSentCount(2);
    }

    public function test_a_transport_failure_does_not_throw_and_a_later_call_still_sends(): void
    {
        $attempt = 0;
        Http::fake(function () use (&$attempt) {
            $attempt++;

            if ($attempt === 1) {
                throw new ConnectionException('frontend unreachable');
            }

            return Http::response(['ok' => true], 200);
        });

        $revalidator = app(FrontendRevalidator::class);
        $revalidator->flush();
        $revalidator->flush();

        // The throwing attempt is not recorded by the fake, so one recorded
        // request proves the second call went out.
        Http::assertSentCount(1);
    }

    public function test_it_waits_for_the_transaction_to_commit(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        DB::beginTransaction();
        app(FrontendRevalidator::class)->flush();
        Http::assertNothingSent();

        DB::commit();

        Http::assertSentCount(1);
    }

    public function test_a_rolled_back_transaction_does_not_revalidate(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        DB::beginTransaction();
        app(FrontendRevalidator::class)->flush();
        DB::rollBack();

        Http::assertNothingSent();
    }

    public function test_the_public_cache_invalidator_revalidates_the_frontend(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 200)]);

        app(PublicCacheInvalidator::class)->invalidate();

        Http::assertSentCount(1);
    }
}
