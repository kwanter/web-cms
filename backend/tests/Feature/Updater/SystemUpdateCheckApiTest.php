<?php

namespace Tests\Feature\Updater;

use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SystemUpdateCheckApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ValidateCsrfToken::class);
    }

    public function test_check_returns_json_error_when_release_lookup_fails(): void
    {
        $user = User::factory()->create(['role' => 'admin_it']);

        Http::fake([
            'api.github.com/repos/*/releases/latest' => Http::response(['message' => 'Not Found'], 404),
        ]);

        $this->actingAs($user)
            ->postJson('/api/v1/admin/system-updates/check')
            ->assertStatus(502)
            ->assertJsonPath('message', 'GitHub release lookup failed: HTTP 404');
    }
}
