<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApplicationCrudTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'role' => 'admin_it',
            'password' => bcrypt('password'),
        ]);
    }

    public function test_can_list_applications(): void
    {
        Application::create(['name' => 'App 1', 'slug' => 'app-1', 'url_link' => 'https://example.com/1']);
        Application::create(['name' => 'App 2', 'slug' => 'app-2', 'url_link' => 'https://example.com/2']);
        Application::create(['name' => 'App 3', 'slug' => 'app-3', 'url_link' => 'https://example.com/3']);

        $response = $this->actingAs($this->user, 'sanctum')->getJson('/api/v1/admin/applications');

        $response->assertOk()
            ->assertJsonCount(3, 'data');
    }

    public function test_can_create_application(): void
    {
        $payload = [
            'name' => 'New Application',
            'slug' => 'new-application',
            'url_link' => 'https://example.com',
        ];

        $response = $this->actingAs($this->user, 'sanctum')->postJson('/api/v1/admin/applications', $payload);

        $response->assertCreated();
        $this->assertDatabaseHas('applications', $payload);
    }

    public function test_can_update_application(): void
    {
        $application = Application::create([
            'name' => 'Old Name',
            'slug' => 'old-name',
            'url_link' => 'https://example.com',
        ]);

        $payload = [
            'name' => 'Updated Name',
            'slug' => 'old-name',
            'url_link' => 'https://example.com',
        ];

        $response = $this->actingAs($this->user, 'sanctum')->putJson("/api/v1/admin/applications/{$application->id}", $payload);

        $response->assertOk();
        $this->assertDatabaseHas('applications', array_merge(['id' => $application->id], $payload));
    }

    public function test_can_delete_application(): void
    {
        $application = Application::create([
            'name' => 'Delete Me',
            'slug' => 'delete-me',
            'url_link' => 'https://example.com',
        ]);

        $response = $this->actingAs($this->user, 'sanctum')->deleteJson("/api/v1/admin/applications/{$application->id}");

        $response->assertNoContent();
        $this->assertDatabaseMissing('applications', ['id' => $application->id]);
    }
}
