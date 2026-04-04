<?php

namespace Tests\Feature\Api\V1\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LoginTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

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
}
