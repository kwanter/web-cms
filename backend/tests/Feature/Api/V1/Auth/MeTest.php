<?php

namespace Tests\Feature\Api\V1\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MeTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'nip' => '123456789012345678',
            'name' => 'Test User',
            'role' => 'admin_it',
        ]);
    }

    public function test_returns_authenticated_user(): void
    {
        $this->actingAs($this->user);

        $response = $this->getJson('/api/v1/auth/user');

        $response->assertOk()
            ->assertJsonStructure([
                'user' => ['id', 'nip', 'name', 'role', 'last_login_at'],
            ])
            ->assertJson([
                'user' => [
                    'nip' => '123456789012345678',
                    'name' => 'Test User',
                    'role' => 'admin_it',
                ],
            ]);
    }

    public function test_returns_401_when_not_authenticated(): void
    {
        $response = $this->getJson('/api/v1/auth/user');

        $response->assertUnauthorized()
            ->assertJson([
                'message' => 'Unauthenticated.',
            ]);
    }
}
