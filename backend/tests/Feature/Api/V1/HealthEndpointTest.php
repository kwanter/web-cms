<?php

namespace Tests\Feature\Api\V1;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HealthEndpointTest extends TestCase
{
    use RefreshDatabase;

    public function test_canonical_health_endpoint_bootstraps(): void
    {
        $this->withoutExceptionHandling();

        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertJsonPath('status', 'ok');
    }

    public function test_reversed_health_path_is_not_the_canonical_endpoint(): void
    {
        $this->getJson('/v1/api/health')->assertNotFound();
    }
}
