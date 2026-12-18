<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\SippSchedule;
use App\Models\User;
use App\Support\SippPushToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The hosting has no terminal, so the office-LAN push token must be issuable
 * from the dashboard. The endpoint returns the plaintext token exactly once
 * and it must immediately work against the push-import endpoints.
 */
class SippPushTokenTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'app.url' => 'https://api.pn-tanahgrogot.go.id',
            'services.cms_api_url' => 'https://admin-api.pn-tanahgrogot.go.id',
        ]);
    }

    public function test_admin_can_issue_a_push_token_from_the_dashboard(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $response = $this->actingAs($admin)
            ->postJson('/api/v1/admin/sipp-schedules/push-token')
            ->assertOk()
            ->assertJsonStructure(['token', 'command']);

        $token = (string) $response->json('token');

        $this->assertNotEmpty($token);
        $this->assertSame(1, $admin->tokens()->count());
        $this->assertStringContainsString('sipp:push', (string) $response->json('command'));
        $this->assertStringContainsString($token, (string) $response->json('command'));
        $this->assertTrue(str_starts_with(
            (string) $response->json('command'),
            'php artisan sipp:push --target=https://admin-api.pn-tanahgrogot.go.id --token=',
        ), 'The generated command must use the CMS API target.');

        // Clear the in-memory web session from the dashboard request above so
        // the freshly issued Bearer token alone authenticates the push import.
        $this->app['auth']->forgetGuards();

        // The freshly issued token authenticates a push import right away.
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => ['2026-10-15'],
                'rows' => [[
                    'external_id' => 'issued-token-row',
                    'hearing_date' => '2026-10-15',
                    'case_number' => '11/Pdt/2026/PN.Tgt',
                    'source_url' => 'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang',
                ]],
            ])
            ->assertOk();

        $this->assertDatabaseHas('sipp_schedules', ['external_id' => sha1('11/Pdt/2026/PN.Tgt|2026-10-15')]);
    }

    public function test_staff_cannot_issue_a_push_token(): void
    {
        $staff = User::factory()->create([
            'role' => 'staff_humas',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($staff)
            ->postJson('/api/v1/admin/sipp-schedules/push-token')
            ->assertStatus(403);

        $this->assertSame(0, $staff->tokens()->count());
    }

    public function test_guests_cannot_issue_a_push_token(): void
    {
        $this->postJson('/api/v1/admin/sipp-schedules/push-token')
            ->assertStatus(401);

        $this->assertSame(0, SippSchedule::query()->count());
    }

    public static function invalidCmsTargets(): array
    {
        return [
            'missing' => [null],
            'public API' => ['https://api.pn-tanahgrogot.go.id'],
            'wrong CMS host' => ['https://unrelated.example.test'],
            'path' => ['https://admin-api.pn-tanahgrogot.go.id/api/v1'],
            'query' => ['https://admin-api.pn-tanahgrogot.go.id?credential=private'],
            'credentials' => ['https://operator:private@admin-api.pn-tanahgrogot.go.id'],
            'insecure' => ['http://admin-api.pn-tanahgrogot.go.id'],
        ];
    }

    #[DataProvider('invalidCmsTargets')]
    public function test_invalid_cms_target_does_not_issue_or_revoke_tokens(?string $target): void
    {
        config(['services.cms_api_url' => $target]);
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);
        $existing = $admin->createToken('existing-office-sync');

        $response = $this->actingAs($admin)
            ->postJson('/api/v1/admin/sipp-schedules/push-token')
            ->assertStatus(503);

        $this->assertSame(1, $admin->tokens()->count());
        $this->assertNotNull($existing->accessToken->fresh());
        $this->assertStringContainsString('CMS_API_URL', (string) $response->json('message'));
        $this->assertStringNotContainsString('operator:private', (string) $response->getContent());
        $this->assertStringNotContainsString('credential=private', (string) $response->getContent());
    }

    public function test_the_dashboard_issues_the_long_lived_ability(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->postJson('/api/v1/admin/sipp-schedules/push-token')
            ->assertOk();

        $this->assertSame([SippPushToken::ABILITY], $admin->tokens()->first()?->abilities);
    }

    public function test_the_push_token_command_issues_the_long_lived_ability(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->artisan('sipp:push-token', ['nip' => $admin->nip])->assertSuccessful();

        $this->assertSame([SippPushToken::ABILITY], $admin->tokens()->first()?->abilities);
    }

    /**
     * Token-only: no session, so only the Bearer token can authorize this call.
     */
    public function test_push_token_outlives_the_global_expiration_window(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $token = $admin->createToken('office-sync', SippPushToken::abilities())->plainTextToken;

        // Well past sanctum.expiration's 14-day window the runner still pushes.
        $this->travel(30)->days();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => ['2026-10-15'],
                'rows' => [[
                    'external_id' => 'long-lived-token-row',
                    'hearing_date' => '2026-10-15',
                    'case_number' => '12/Pdt/2026/PN.Tgt',
                    'source_url' => 'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang',
                ]],
            ])
            ->assertOk();
    }

    public function test_ordinary_tokens_still_expire(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $token = $admin->createToken('browser-session')->plainTextToken;

        $this->travel(30)->days();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => ['2026-10-15'],
                'rows' => [],
            ])
            ->assertUnauthorized();
    }

    public function test_a_deactivated_account_stops_its_long_lived_push_token(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $token = $admin->createToken('office-sync', SippPushToken::abilities())->plainTextToken;

        $admin->forceFill(['is_active' => false])->save();
        $this->travel(30)->days();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/admin/sipp-schedules/import', [
                'dates' => ['2026-10-15'],
                'rows' => [],
            ])
            ->assertUnauthorized();
    }
}
