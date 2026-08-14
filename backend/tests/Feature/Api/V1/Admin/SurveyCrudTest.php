<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Survey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SurveyCrudTest extends TestCase
{
    use RefreshDatabase;

    protected function adminIt(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    protected function staffHumas(): User
    {
        return User::factory()->create(['role' => 'staff_humas']);
    }

    public function test_admin_can_list_surveys(): void
    {
        Survey::factory()->create(['period' => '2024', 'survey_type' => 'skm']);

        $response = $this->actingAs($this->adminIt(), 'sanctum')->getJson('/api/v1/admin/surveys');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonStructure(['data', 'links', 'meta'])
            ->assertJsonPath('data.0.survey_type', 'skm');
    }

    public function test_admin_can_store_survey(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'ipk',
            'period' => '2025',
            'score' => 4.1,
            'link_detail' => 'https://example.com/ipk',
            'summary' => 'Ringkasan survey.',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.survey_type', 'ipk');

        $this->assertDatabaseHas('surveys', ['survey_type' => 'ipk', 'period' => '2025']);
    }

    public function test_admin_can_show_survey(): void
    {
        $survey = Survey::factory()->create(['survey_type' => 'spkp', 'period' => '2024']);

        $response = $this->actingAs($this->adminIt(), 'sanctum')->getJson("/api/v1/admin/surveys/{$survey->id}");

        $response->assertOk()
            ->assertJsonPath('data.id', $survey->id)
            ->assertJsonPath('data.survey_type', 'spkp');
    }

    public function test_admin_can_update_survey(): void
    {
        $survey = Survey::factory()->create(['score' => 3.5]);

        $response = $this->actingAs($this->adminIt(), 'sanctum')->putJson("/api/v1/admin/surveys/{$survey->id}", [
            'score' => 4.7,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.score', 4.7);

        $this->assertSame(4.7, (float) $survey->fresh()->score);
    }

    public function test_admin_can_destroy_survey(): void
    {
        $survey = Survey::factory()->create();

        $response = $this->actingAs($this->adminIt(), 'sanctum')->deleteJson("/api/v1/admin/surveys/{$survey->id}");

        $response->assertNoContent();
        $this->assertDatabaseMissing('surveys', ['id' => $survey->id]);
    }

    public function test_store_rejects_unknown_survey_type(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'nope',
            'period' => '2025',
            'score' => 4.0,
        ]);

        $response->assertUnprocessable();
    }

    public function test_staff_humas_can_crud_surveys(): void
    {
        $staff = $this->staffHumas();

        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/admin/surveys')->assertOk();

        $survey = Survey::factory()->create();

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/surveys', [
                'survey_type' => 'skm',
                'period' => '2025',
                'score' => 3.9,
            ])
            ->assertCreated();

        $this->actingAs($staff, 'sanctum')->putJson("/api/v1/admin/surveys/{$survey->id}", ['score' => 4.2])->assertOk();
        $this->actingAs($staff, 'sanctum')->deleteJson("/api/v1/admin/surveys/{$survey->id}")->assertNoContent();
    }

    public function test_unauthenticated_user_cannot_access_surveys(): void
    {
        $this->getJson('/api/v1/admin/surveys')->assertUnauthorized();
    }
}
