<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\SippSchedule;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Pins the admin + public SippSchedule wire shape.
 *
 * Admin: SippScheduleResource (AdminSippScheduleController::index).
 * Public: PublicSippScheduleResource + paginator (Public\JadwalSidangController).
 * Frontend mirror: frontend/src/lib/cms-types.ts (ApiSippSchedule /
 * ApiScheduleResponse). If this test fails, the API contract changed — update
 * BOTH sides.
 */
class SippScheduleContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        // public() scope requires is_active + hearing_date within today..+14d.
        SippSchedule::factory()->create([
            'is_active' => true,
            'hearing_date' => now()->addDays(3)->toDateString(),
            'deactivated_at' => null,
        ]);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_admin_sipp_schedule_index_wire_shape(): void
    {
        $response = $this->getJson('/api/v1/admin/sipp-schedules');

        $response->assertOk();
        $payload = $response->json();
        $item = $payload['data'][0];

        $this->assertSame(
            [
                'agenda', 'case_number', 'courtroom', 'created_at', 'external_id',
                'hearing_date', 'hearing_time', 'id', 'is_active',
                'parties_summary', 'source_url', 'updated_at',
            ],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertIsBool($item['is_active']);

        // admin envelope carries pagination links + meta.
        $this->assertArrayHasKey('links', $payload);
        $this->assertArrayHasKey('meta', $payload);
    }

    public function test_public_jadwal_sidang_wire_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/jadwal-sidang');

        $response->assertOk();
        $envelope = $response->json();

        // paginator envelope shape consumed by the frontend.
        foreach (['data', 'current_page', 'last_page', 'per_page', 'total'] as $field) {
            $this->assertArrayHasKey($field, $envelope, "public jadwal-sidang missing: {$field}");
        }

        $item = $envelope['data'][0];

        $this->assertSame(
            [
                'agenda', 'case_number', 'courtroom', 'created_at', 'deactivated_at',
                'external_id', 'hearing_date', 'hearing_time', 'id', 'is_active',
                'last_seen_at', 'parties_summary', 'raw_payload', 'source_url',
                'updated_at',
            ],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertIsBool($item['is_active']);
        $this->assertIsInt($envelope['total']);
    }

    /**
     * Runtime signature: timestamp.GET./path.sha256(empty body), HMAC-SHA256
     * with the configured shared secret. Path includes the leading slash.
     */
    private function signedGetJson(string $uri): TestResponse
    {
        $secret = (string) config('app.api_shared_secret');
        $timestamp = (string) time();
        $path = '/'.ltrim((string) parse_url($uri, PHP_URL_PATH), '/');
        $stringToSign = implode('.', [$timestamp, 'GET', $path, hash('sha256', '')]);
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->withHeaders([
            'X-API-Timestamp' => $timestamp,
            'X-API-Signature' => $signature,
        ])->get($uri);
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
