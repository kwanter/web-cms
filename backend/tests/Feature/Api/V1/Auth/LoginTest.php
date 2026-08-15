<?php

namespace Tests\Feature\Api\V1\Auth;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class LoginTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutMiddleware(ValidateCsrfToken::class);

        $this->user = User::factory()->create([
            'nip' => '123456789012345678',
            'password' => bcrypt('password123'),
            'role' => 'staff_humas',
        ]);
    }

    public function test_successful_login(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '123456789012345678',
            'password' => 'password123',
        ]);

        $response->assertOk()
            ->assertJsonStructure([
                'user' => ['id', 'nip', 'name', 'role', 'last_login_at'],
                'message',
            ])
            ->assertJson([
                'user' => [
                    'nip' => '123456789012345678',
                    'role' => 'staff_humas',
                ],
                'message' => 'Login berhasil.',
            ]);
    }

    public function test_login_writes_single_audit_row_and_no_cache_invalidation(): void
    {
        // B3: the Login listener must be the only writer — no User::update()
        // in the controller, so no AuditObserver update row and no
        // PublicCacheInvalidator flush per login.
        Cache::put('homepage:payload', ['cached' => true]);
        Cache::put('public:cache:version', 7);

        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '123456789012345678',
            'password' => 'password123',
        ]);

        $response->assertOk();

        $this->assertSame(1, AuditLog::query()->where('action_type', 'login')->count());
        $this->assertSame(0, AuditLog::query()->where('action_type', 'update')->count());

        $this->assertSame(['cached' => true], Cache::get('homepage:payload'));
        $this->assertSame(7, Cache::get('public:cache:version'));

        $this->assertNotNull($this->user->fresh()->last_login_at);
    }

    public function test_inactive_user_cannot_login(): void
    {
        $this->user->update(['is_active' => false]);

        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '123456789012345678',
            'password' => 'password123',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['nip']);

        $this->assertGuest('web');
    }

    public function test_inactive_authenticated_user_cannot_access_admin_api(): void
    {
        $this->user->update(['is_active' => false]);

        $this->actingAs($this->user, 'sanctum')
            ->getJson('/api/v1/admin/dashboard/stats')
            ->assertForbidden();
    }

    public function test_login_fails_with_invalid_nip(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => 'invalid-nip',
            'password' => 'password123',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['nip']);
    }

    public function test_login_fails_with_invalid_password(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '123456789012345678',
            'password' => 'wrong-password',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['nip']);
    }

    public function test_login_requires_nip(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'password' => 'password123',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['nip']);
    }

    public function test_login_requires_password(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '123456789012345678',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);
    }

    public function test_login_rate_limiting(): void
    {
        // Make 60 requests (the rate limit)
        for ($i = 0; $i < 60; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'nip' => '123456789012345678',
                'password' => 'wrong-password',
            ]);
        }

        // 61st request should be rate limited
        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '123456789012345678',
            'password' => 'wrong-password',
        ]);

        $response->assertStatus(429); // Too Many Requests
    }

    public function test_login_ip_rate_limiting_blocks_credential_stuffing(): void
    {
        // AUD-38: a credential-stuffing list of public NIPs rotates past the
        // per-NIP `throttle:login` (5/min per nip|ip) — each NIP gets its own
        // bucket. The per-IP `throttle:login-ip` (10/min per ip) must cap the
        // total regardless of which NIP is tried.
        for ($i = 0; $i < 10; $i++) {
            $nip = str_pad((string) (980000000000000000 + $i), 18, '0', STR_PAD_LEFT);

            $this->postJson('/api/v1/auth/login', [
                'nip' => $nip,
                'password' => 'wrong-password',
            ]);
        }

        // 11th request from the same IP with yet another unique NIP → 429.
        $response = $this->postJson('/api/v1/auth/login', [
            'nip' => '990000000000000099',
            'password' => 'wrong-password',
        ]);

        $response->assertStatus(429);
    }
}
