<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\IntegrationRun;
use App\Models\Setting;
use App\Models\User;
use App\Services\Integrations\IntegrationSettings;
use App\Support\SippPushToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * When the office-LAN push runner feeds production, the hosting must stop
 * trying to fetch SIPP itself (its outbound connection is refused). The two
 * toggles gate the in-app FETCH only — the push-import endpoints keep
 * accepting data, which is the whole point of the runner.
 */
class SippSyncToggleTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);
    }

    private function setToggle(string $key, string $value): void
    {
        Setting::query()->updateOrCreate(
            ['key' => $key],
            ['group' => 'integrations', 'value' => $value, 'is_public' => false],
        );
    }

    public function test_toggles_default_to_enabled(): void
    {
        $this->assertTrue(IntegrationSettings::scheduleSyncEnabled());
        $this->assertTrue(IntegrationSettings::statisticsSyncEnabled());
    }

    public function test_schedule_sync_endpoint_refuses_when_disabled(): void
    {
        $this->setToggle('sipp_schedule_sync_enabled', 'false');

        $this->actingAs($this->admin())
            ->postJson('/api/v1/admin/sipp-schedules/sync')
            ->assertStatus(409)
            ->assertJsonPath('message', fn (string $message) => str_contains($message, 'dimatikan'));

        $this->assertSame(0, IntegrationRun::query()->count(), 'A disabled sync must not record a run.');
    }

    public function test_statistics_sync_endpoint_refuses_when_disabled(): void
    {
        $this->setToggle('sipp_statistics_sync_enabled', 'false');

        $this->actingAs($this->admin())
            ->postJson('/api/v1/admin/case-statistics/sync', ['month' => '10', 'year' => '2026'])
            ->assertStatus(409)
            ->assertJsonPath('message', fn (string $message) => str_contains($message, 'dimatikan'));

        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_scheduled_commands_skip_fetching_when_disabled(): void
    {
        $this->setToggle('sipp_schedule_sync_enabled', 'false');
        $this->setToggle('sipp_statistics_sync_enabled', 'false');

        Http::fake();

        $this->artisan('integrations:sync-sipp')->assertSuccessful();
        $this->artisan('sync:sipp-statistics', ['--month' => '10', '--year' => '2026'])->assertSuccessful();

        Http::assertNothingSent();
        $this->assertSame(0, IntegrationRun::query()->count());
    }

    public function test_push_import_keeps_working_while_in_app_sync_is_disabled(): void
    {
        config([
            'sipp_statistics.published_ids' => [34],
            'sipp_statistics.suppressed_ids' => [],
        ]);

        $this->setToggle('sipp_schedule_sync_enabled', 'false');
        $this->setToggle('sipp_statistics_sync_enabled', 'false');

        $token = $this->admin()->createToken('office-sync', SippPushToken::abilities())->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => ['2026-10-15'],
                'rows' => [[
                    'external_id' => 'toggle-row',
                    'hearing_date' => '2026-10-15',
                    'case_number' => '11/Pdt/2026/PN.Tgt',
                    'source_url' => 'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang',
                ]],
            ])
            ->assertOk();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/case-statistics/import', [
                'snapshot' => 'sipp-statistics-snapshot/v1',
                'period' => '2026-10',
                'total_sisa' => 1,
                'rows' => [[
                    'case_type' => 'perdata',
                    'classification' => 'Gugatan',
                    'sipp_classification_id' => 34,
                    'sisa_bulan_lalu' => 0,
                    'perkara_masuk' => 1,
                    'putus' => 0,
                    'minutasi' => 0,
                    'belum_minutasi' => 0,
                    'sisa' => 1,
                ]],
            ])
            ->assertOk();

        $this->assertDatabaseHas('sipp_schedules', ['external_id' => sha1('11/Pdt/2026/PN.Tgt|2026-10-15')]);
        $this->assertDatabaseHas('case_statistics', ['period' => '2026-10', 'classification' => 'Gugatan']);
    }

    public function test_ping_endpoint_still_works_when_disabled(): void
    {
        // The reachability probe must stay available: it is how the operator
        // decides whether to switch back to in-app sync.
        $this->setToggle('sipp_schedule_sync_enabled', 'false');

        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang', 'is_public' => true],
        );

        Http::fake([
            'https://1.1.1.1/sipp-api/api/v1/ping' => Http::response(['status' => true, 'meta' => [], 'data' => []]),
        ]);

        $this->actingAs($this->admin())
            ->postJson('/api/v1/admin/sipp-schedules/ping')
            ->assertOk()
            ->assertJsonPath('reachable', true);
    }
}
