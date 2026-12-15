<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Public;

use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\URL;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class SetCacheHeadersTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_unsigned_401_responses_are_never_marked_publicly_cacheable(): void
    {
        foreach (['/api/v1/public/navigation', '/api/v1/public/posts'] as $uri) {
            $response = $this->getJson($uri);
            $response->assertUnauthorized();

            $cacheControl = (string) $response->headers->get('Cache-Control', '');
            $this->assertStringNotContainsString('public', $cacheControl);
            $this->assertStringNotContainsString('s-maxage', $cacheControl);
            $this->assertStringNotContainsString('public', (string) $response->headers->get('Cloudflare-CDN-Cache-Control', ''));
        }
    }

    public function test_successful_public_reads_keep_the_stale_policy_for_cloudflare_only(): void
    {
        $response = $this->signedGetJson('/api/v1/public/navigation');
        $response->assertOk();

        // s-maxage disables stale-while-revalidate and stale-if-error at Cloudflare,
        // so the edge policy travels in the header only Cloudflare reads.
        // Symfony may reorder Cache-Control, so compare directives, not the raw string.
        $directives = fn (string $header): array => collect(explode(',', $header))
            ->map(fn (string $directive): string => trim($directive))
            ->sort()
            ->values()
            ->all();

        $this->assertSame(['max-age=60', 'public'], $directives((string) $response->headers->get('Cache-Control')));
        $this->assertSame(
            ['max-age=300', 'public', 'stale-if-error=86400', 'stale-while-revalidate=300'],
            $directives((string) $response->headers->get('Cloudflare-CDN-Cache-Control')),
        );
    }

    public function test_preview_reads_carry_no_browser_or_edge_cache_header(): void
    {
        $preview = parse_url((string) URL::temporarySignedRoute(
            'api.v1.public.previews.posts',
            now()->addMinutes(10),
            ['post' => Post::factory()->create(['post_type' => 'post'])->id],
        ));

        $response = $this->signedGetJson($preview['path'].'?'.$preview['query']);
        $response->assertOk();

        $this->assertStringNotContainsString('public', (string) $response->headers->get('Cache-Control', ''));
        $this->assertNull($response->headers->get('Cloudflare-CDN-Cache-Control'));
    }
}
