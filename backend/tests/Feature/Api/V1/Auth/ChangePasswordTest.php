<?php

namespace Tests\Feature\Api\V1\Auth;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ChangePasswordTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_cannot_change_a_password(): void
    {
        $this->putJson('/api/v1/auth/password', [
            'current_password' => 'OldStrongPass123',
            'password' => 'NewStrongPass123',
            'password_confirmation' => 'NewStrongPass123',
        ])->assertUnauthorized();
    }

    public function test_staff_humas_can_change_password_and_browser_sessions_and_generic_tokens_are_revoked(): void
    {
        config(['session.driver' => 'database']);

        $staff = User::factory()->staff()->create(['password' => 'OldStrongPass123']);
        $otherUser = User::factory()->admin()->create();
        $otherUserPasswordHash = $otherUser->password;
        $genericToken = $staff->createToken('generic-token');

        DB::table('sessions')->insert([
            $this->sessionRow('staff-session-one', $staff),
            $this->sessionRow('staff-session-two', $staff),
            $this->sessionRow('admin-session', $otherUser),
        ]);

        $this->actingAs($staff, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => 'NewStrongPass123',
                'password_confirmation' => 'NewStrongPass123',
                'user_id' => $otherUser->id,
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('NewStrongPass123', $staff->fresh()->password));
        $this->assertFalse(Hash::check('OldStrongPass123', $staff->fresh()->password));
        $this->assertSame($otherUserPasswordHash, $otherUser->fresh()->password);
        $this->assertDatabaseMissing('sessions', ['id' => 'staff-session-one']);
        $this->assertDatabaseMissing('sessions', ['id' => 'staff-session-two']);
        $this->assertDatabaseHas('sessions', [
            'id' => 'admin-session',
            'user_id' => $otherUser->getAuthIdentifier(),
        ]);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/auth/user')->assertUnauthorized();

        $this->assertDatabaseMissing('personal_access_tokens', [
            'id' => $genericToken->accessToken->id,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'nip' => $staff->nip,
            'password' => 'NewStrongPass123',
        ])->assertOk();
    }

    public function test_admin_it_must_provide_valid_current_password_to_change_password(): void
    {
        $admin = User::factory()->admin()->create(['password' => 'OldStrongPass123']);

        $this->actingAs($admin, 'web')
            ->putJson('/api/v1/auth/password', [
                'password' => 'NewStrongPass123',
                'password_confirmation' => 'NewStrongPass123',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password']);

        $this->actingAs($admin, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'WrongPassword123',
                'password' => 'NewStrongPass123',
                'password_confirmation' => 'NewStrongPass123',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password']);

        $this->actingAs($admin, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => 'NewStrongPass123',
                'password_confirmation' => 'NewStrongPass123',
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('NewStrongPass123', $admin->fresh()->password));
    }

    public function test_password_requires_minimum_length(): void
    {
        $staff = User::factory()->staff()->create(['password' => 'OldStrongPass123']);

        $this->actingAs($staff, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => '1234567',
                'password_confirmation' => '1234567',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);
    }

    public function test_password_accepts_the_eight_character_minimum(): void
    {
        $staff = User::factory()->staff()->create(['password' => 'OldStrongPass123']);

        $this->actingAs($staff, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => '12345678',
                'password_confirmation' => '12345678',
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('12345678', $staff->fresh()->password));
    }

    public function test_password_rejects_an_empty_value(): void
    {
        $staff = User::factory()->staff()->create(['password' => 'OldStrongPass123']);

        $this->actingAs($staff, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => '',
                'password_confirmation' => '',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);
    }

    public function test_password_requires_matching_confirmation(): void
    {
        $staff = User::factory()->staff()->create(['password' => 'OldStrongPass123']);

        $this->actingAs($staff, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => 'NewStrongPass123',
                'password_confirmation' => 'DifferentStrongPass123',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);
    }

    public function test_password_change_rolls_back_if_session_invalidation_fails(): void
    {
        config(['session.driver' => 'database']);
        $staff = User::factory()->staff()->create(['password' => 'OldStrongPass123']);
        DB::table('sessions')->insert($this->sessionRow('staff-session', $staff));
        DB::connection()->beforeExecuting(static function (string $query): void {
            if (preg_match('/\Adelete from ["`]?sessions["`]? /i', $query) === 1) {
                throw new \RuntimeException('session deletion failed');
            }
        });

        $this->actingAs($staff, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => 'NewStrongPass123',
                'password_confirmation' => 'NewStrongPass123',
            ])
            ->assertServerError();

        $this->assertTrue(Hash::check('OldStrongPass123', $staff->fresh()->password));
        $this->assertDatabaseHas('sessions', [
            'id' => 'staff-session',
            'user_id' => $staff->getAuthIdentifier(),
        ]);
    }

    public function test_password_change_fails_closed_when_sessions_use_a_separate_connection(): void
    {
        config([
            'database.connections.secondary_sessions' => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
            'session.driver' => 'database',
            'session.connection' => 'secondary_sessions',
        ]);
        DB::purge('secondary_sessions');
        Schema::connection('secondary_sessions')->create('sessions', function (Blueprint $table): void {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });

        $staff = User::factory()->staff()->create(['password' => 'OldStrongPass123']);
        DB::connection('secondary_sessions')->table('sessions')->insert(
            $this->sessionRow('staff-session', $staff)
        );

        $this->actingAs($staff, 'web')
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'OldStrongPass123',
                'password' => 'NewStrongPass123',
                'password_confirmation' => 'NewStrongPass123',
            ])
            ->assertStatus(503);

        $this->assertTrue(Hash::check('OldStrongPass123', $staff->fresh()->password));
        $this->assertTrue(
            DB::connection('secondary_sessions')->table('sessions')
                ->where('id', 'staff-session')
                ->exists()
        );
    }

    /** @return array<string, int|string> */
    private function sessionRow(string $id, User $user): array
    {
        return [
            'id' => $id,
            'user_id' => (string) $user->getAuthIdentifier(),
            'ip_address' => '127.0.0.1',
            'user_agent' => 'Feature test',
            'payload' => 'session-payload',
            'last_activity' => time(),
        ];
    }
}
