<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\CaseStatistic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CaseStatisticCrudTest extends TestCase
{
    use RefreshDatabase;

    protected function adminIt(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    public function test_list_clamps_per_page_to_100(): void
    {
        $admin = $this->adminIt();
        CaseStatistic::factory()->count(3)->sequence(
            ['period' => '2024'],
            ['period' => '2023'],
            ['period' => '2022'],
        )->create();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/case-statistics?per_page=500')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 100);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/case-statistics?per_page=0')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 1);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/case-statistics')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 15);
    }
}
