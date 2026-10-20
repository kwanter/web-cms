<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The SIPP web is only reachable from the hosting when its published IP
 * forwards to the internal server — which has silently broken before. The
 * admin ping endpoint answers "can this hosting actually reach the SIPP web
 * right now?" (DNS + HTTP) and whether the configured API key is accepted.
 *
 * The probe performs an outbound third-party HTTP request, so it is
 * POST-only: admin GET requests are read-only (Ticket-005).
 */
class SippPingTest extends TestCase
{
    use RefreshDatabase;

    private const PING_URL = 'https://1.1.1.1/sipp-api/api/v1/ping';

    protected function setUp(): void
    {
        parent::setUp();

        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang', 'is_public' => true],
        );

        $this->actingAs(User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]));
    }

    public function test_ping_reports_a_reachable_server_with_a_valid_key(): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'sipp_test_key', 'is_public' => false],
        );

        Http::fake([
            self::PING_URL => Http::response([
                'status' => true,
                'meta' => ['rate_limit_per_minute' => 30, 'key_prefix' => 'sipp_test_key'],
                'data' => [],
            ]),
        ]);

        $this->postJson('/api/v1/admin/sipp-schedules/ping')
            ->assertOk()
            ->assertJsonPath('reachable', true)
            ->assertJsonPath('http_status', 200)
            ->assertJsonPath('key.configured', true)
            ->assertJsonPath('key.valid', true)
            ->assertJsonPath('private_ip', false)
            ->assertJson(['resolved_ips' => ['1.1.1.1']]);

        Http::assertSent(fn ($request) => $request->hasHeader('X-API-KEY', 'sipp_test_key'));
    }

    public function test_ping_reports_an_unreachable_server(): void
    {
        Http::fake(fn () => throw new ConnectionException(
            'cURL error 7: Failed to connect — Connection refused'
        ));

        $response = $this->postJson('/api/v1/admin/sipp-schedules/ping');
        $response
            ->assertOk()
            ->assertJsonPath('reachable', false)
            ->assertJsonPath('http_status', null)
            ->assertJsonPath('resolved_ips.0', '1.1.1.1');
    }

    public function test_ping_reports_a_reachable_server_with_an_invalid_key(): void
    {
        // No key configured: the ping still proves reachability, and the 401
        // tells the operator the key is missing.
        Http::fake([
            self::PING_URL => Http::response([
                'status' => false,
                'error' => ['code' => 'UNAUTHORIZED', 'message' => 'Invalid or missing API key.'],
            ], 401),
        ]);

        $this->postJson('/api/v1/admin/sipp-schedules/ping')
            ->assertOk()
            ->assertJsonPath('reachable', true)
            ->assertJsonPath('http_status', 401)
            ->assertJsonPath('key.configured', false)
            ->assertJsonPath('key.valid', false);
    }

    public function test_ping_flags_private_addresses_without_requesting(): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_url'],
            ['group' => 'integrations', 'value' => 'https://192.168.5.11/sipp-api/api/v1/jadwal-sidang', 'is_public' => true],
        );

        Http::fake();

        $this->postJson('/api/v1/admin/sipp-schedules/ping')
            ->assertOk()
            ->assertJsonPath('reachable', false)
            ->assertJsonPath('private_ip', true)
            ->assertJson(['resolved_ips' => ['192.168.5.11']]);

        Http::assertNothingSent();
    }

    /**
     * The probe performs an outbound third-party HTTP request, so it may not
     * be reachable through a GET: admin GET requests are read-only.
     */
    public function test_ping_endpoint_rejects_get_requests(): void
    {
        Http::fake([
            self::PING_URL => Http::response(['status' => true, 'meta' => [], 'data' => []]),
        ]);

        $this->getJson('/api/v1/admin/sipp-schedules/ping')
            ->assertStatus(405);
    }

    /**
     * A rejected GET must not reach the outbound probe: the route layer
     * denies the request before any third-party HTTP is attempted.
     */
    public function test_rejected_get_ping_makes_no_outgoing_http_request(): void
    {
        Http::fake([
            self::PING_URL => Http::response(['status' => true, 'meta' => [], 'data' => []]),
        ]);

        $this->getJson('/api/v1/admin/sipp-schedules/ping');

        Http::assertNothingSent();
    }
}
