<?php

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StatusControllerTest extends TestCase
{
    use RefreshDatabase;

    public function test_status_disabled_by_default(): void
    {
        $this->getJson('/api/v1/status?token=anything')
            ->assertStatus(503)
            ->assertJson(['status' => 'disabled']);
    }

    public function test_status_unauthorized_without_token(): void
    {
        Setting::query()->updateOrCreate(['key' => 'status_page_enabled'], [
            'group' => 'status', 'value' => '1', 'is_public' => true,
        ]);
        Setting::query()->updateOrCreate(['key' => 'status_page_token'], [
            'group' => 'status', 'value' => 'correct-token', 'is_public' => true,
        ]);

        $this->getJson('/api/v1/status')
            ->assertStatus(401)
            ->assertJson(['status' => 'unauthorized']);
    }

    public function test_status_unauthorized_with_wrong_token(): void
    {
        Setting::query()->updateOrCreate(['key' => 'status_page_enabled'], [
            'group' => 'status', 'value' => '1', 'is_public' => true,
        ]);
        Setting::query()->updateOrCreate(['key' => 'status_page_token'], [
            'group' => 'status', 'value' => 'correct-token', 'is_public' => true,
        ]);

        $this->getJson('/api/v1/status?token=wrong-token')
            ->assertStatus(401);
    }

    public function test_status_ok_with_valid_token(): void
    {
        Setting::query()->updateOrCreate(['key' => 'status_page_enabled'], [
            'group' => 'status', 'value' => '1', 'is_public' => true,
        ]);
        Setting::query()->updateOrCreate(['key' => 'status_page_token'], [
            'group' => 'status', 'value' => 'test-token', 'is_public' => true,
        ]);

        $response = $this->withHeader('X-Status-Token', 'test-token')
            ->getJson('/api/v1/status');

        $response->assertOk()
            ->assertJsonStructure([
                'app' => ['name', 'version', 'environment', 'maintenance'],
                'deploy' => ['at', 'sha'],
                'db' => ['status', 'latency_ms', 'driver'],
                'cache' => ['status', 'driver'],
                'queue' => ['connection', 'pending', 'failed'],
                'disk' => ['status', 'path'],
            ]);
    }

    public function test_status_accepts_header_token(): void
    {
        Setting::query()->updateOrCreate(['key' => 'status_page_enabled'], [
            'group' => 'status', 'value' => '1', 'is_public' => true,
        ]);
        Setting::query()->updateOrCreate(['key' => 'status_page_token'], [
            'group' => 'status', 'value' => 'header-token', 'is_public' => true,
        ]);

        $this->withHeaders(['X-Status-Token' => 'header-token'])
            ->getJson('/api/v1/status')
            ->assertOk();
    }
}
