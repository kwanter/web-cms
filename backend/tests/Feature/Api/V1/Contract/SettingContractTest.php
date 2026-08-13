<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Pins the admin Setting wire shape (SettingController).
 *
 * Frontend mirror: frontend/src/lib/cms-admin-types.ts (AdminSetting).
 * If this test fails, the API contract changed — update BOTH sides.
 */
class SettingContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_admin_setting_index_wire_shape(): void
    {
        Setting::factory()->create([
            'group' => 'general',
            'key' => 'site_name',
            'value' => 'PN Tanah Grogot',
            'is_public' => true,
        ]);

        $response = $this->getJson('/api/v1/admin/settings');

        $response->assertOk();
        $groups = $response->json();
        $this->assertArrayHasKey('general', $groups);

        // Response is grouped by group name; each item carries the Setting keys.
        // (DefaultSettingsSeeder runs per base TestCase, so [0] is not ours.)
        $item = collect($groups['general'])->firstWhere('key', 'site_name');
        $this->assertNotNull($item, 'seeded site_name setting missing from general group');

        $this->assertSame(
            ['id', 'is_public', 'key', 'value'],
            $this->sortedKeys($item),
        );

        $this->assertIsInt($item['id']);
        $this->assertIsBool($item['is_public']);
        $this->assertSame('PN Tanah Grogot', $item['value']);
    }

    public function test_admin_setting_update_wire_shape(): void
    {
        Setting::factory()->create([
            'group' => 'general',
            'key' => 'site_name',
            'value' => 'Old',
            'is_public' => true,
        ]);

        $response = $this->putJson('/api/v1/admin/settings', [
            'settings' => [
                ['key' => 'site_name', 'value' => 'New Name'],
            ],
        ]);

        $response->assertOk();
        $this->assertSame(['message'], $this->sortedKeys($response->json()));
        $this->assertSame('Settings updated successfully.', $response->json('message'));

        $this->assertSame('New Name', Setting::query()->where('key', 'site_name')->value('value'));
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
