<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\CaseStatistic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Pins the admin + public CaseStatistic wire shape.
 *
 * Admin: CaseStatisticResource (Admin\CaseStatisticController::index).
 * Public: PublicCaseStatisticResource (Public\CaseStatisticController).
 * Frontend mirror: frontend/src/lib/cms-types.ts (ApiCaseStatistic).
 * If this test fails, the API contract changed — update BOTH sides.
 */
class CaseStatisticContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        CaseStatistic::factory()->create([
            'period' => '2024',
            'case_type' => 'pidana',
            'classification' => 'masuk',
        ]);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_admin_case_statistic_index_wire_shape(): void
    {
        $response = $this->getJson('/api/v1/admin/case-statistics');

        $response->assertOk();
        $payload = $response->json();
        $item = $payload['data'][0];

        $this->assertSame(
            [
                'belum_minutasi', 'case_type', 'classification', 'created_at', 'id',
                'minutasi', 'period', 'perkara_masuk', 'putus', 'sipp_classification_id',
                'sisa', 'sisa_bulan_lalu', 'updated_at',
            ],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertSame('pidana', $item['case_type']);
        $this->assertIsInt($item['perkara_masuk']);

        // admin envelope carries pagination links + meta.
        $this->assertArrayHasKey('links', $payload);
        $this->assertArrayHasKey('meta', $payload);
    }

    public function test_public_case_statistic_index_wire_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/case-statistics');

        $response->assertOk();
        $envelope = $response->json();

        // Typed single-collection envelope.
        $this->assertArrayHasKey('data', $envelope);
        $item = $envelope['data'][0];

        $this->assertSame(
            [
                'belum_minutasi', 'case_type', 'classification', 'created_at', 'id',
                'minutasi', 'period', 'perkara_masuk', 'putus', 'sisa',
                'sisa_bulan_lalu', 'updated_at',
            ],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertSame('pidana', $item['case_type']);
        $this->assertIsInt($item['perkara_masuk']);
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
