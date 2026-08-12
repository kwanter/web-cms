<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SentryIntegrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_app_boots_with_empty_sentry_dsn(): void
    {
        // DSN is empty in phpunit.xml. App should boot and serve requests normally.
        $response = $this->getJson('/api/v1/health');

        $response->assertOk();
    }

    public function test_exception_reporting_does_not_crash_without_sentry(): void
    {
        // Force an exception through the reporting pipeline.
        // With empty DSN, the Sentry reportable callback should no-op.
        $this->actingAs(
            User::factory()->create(['role' => 'admin_it']),
            'sanctum'
        );

        // Hit a non-existent resource to trigger a 404 → reportable path.
        $response = $this->getJson('/api/v1/admin/posts/999999');

        $response->assertNotFound();
    }

    public function test_sentry_config_resolves_release_from_app_version(): void
    {
        $release = config('sentry.release');

        $this->assertNotNull($release);
        $this->assertNotEquals('unknown', $release);
    }
}
