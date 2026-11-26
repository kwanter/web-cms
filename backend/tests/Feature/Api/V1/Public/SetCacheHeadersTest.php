<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Public;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SetCacheHeadersTest extends TestCase
{
    use RefreshDatabase;

    public function test_unsigned_401_responses_are_never_marked_publicly_cacheable(): void
    {
        foreach (['/api/v1/public/navigation', '/api/v1/public/posts'] as $uri) {
            $response = $this->getJson($uri);
            $response->assertUnauthorized();

            $cacheControl = (string) $response->headers->get('Cache-Control', '');
            $this->assertStringNotContainsString('public', $cacheControl);
            $this->assertStringNotContainsString('s-maxage', $cacheControl);
        }
    }
}
