<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Survey;
use App\Models\User;
use App\Policies\SurveyPolicy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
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

    public function test_store_accepts_respondent_data(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'skm',
            'period' => '2026-Q2',
            'score' => 88.5,
            'respondents_total' => 123,
            'respondents_male' => 54,
            'respondents_female' => 69,
            'edu_tidak_sekolah' => 0,
            'edu_sd' => 18,
            'edu_smp' => 27,
            'edu_sma_smk' => 41,
            'edu_d1' => 3,
            'edu_d2' => 2,
            'edu_d3' => 6,
            'edu_d4' => 4,
            'edu_s1' => 18,
            'edu_s2' => 3,
            'edu_s3' => 1,
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.respondents_total', 123)
            ->assertJsonPath('data.edu_sma_smk', 41);

        $this->assertDatabaseHas('surveys', [
            'survey_type' => 'skm',
            'period' => '2026-Q2',
            'respondents_total' => 123,
            'edu_sma_smk' => 41,
        ]);
    }

    public function test_store_accepts_custom_max_score(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'ipk',
            'period' => '2026-Q2',
            'score' => 3.4,
            'max_score' => 4.0,
        ]);

        $response->assertCreated();

        $this->assertSame(4.0, (float) $response->json('data.max_score'));
        $this->assertDatabaseHas('surveys', ['survey_type' => 'ipk', 'period' => '2026-Q2', 'max_score' => 4.0]);
    }

    public function test_store_rejects_zero_max_score(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'ipk',
            'period' => '2026-Q3',
            'score' => 80.0,
            'max_score' => 0,
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('max_score');
    }

    public function test_store_rejects_gender_split_exceeding_total(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'skm',
            'period' => '2026-Q3',
            'score' => 80.0,
            'respondents_total' => 100,
            'respondents_male' => 70,
            'respondents_female' => 70,
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('respondents_male');
    }

    public function test_store_rejects_education_sum_exceeding_total(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'ipk',
            'period' => '2026-Q3',
            'score' => 70.0,
            'respondents_total' => 50,
            'edu_sd' => 40,
            'edu_smp' => 40,
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['education']);
    }

    public function test_store_persists_each_education_column_separately(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/surveys', [
            'survey_type' => 'ipk',
            'period' => '2026-Q4',
            'score' => 70.0,
            'respondents_total' => 50,
            'edu_tidak_sekolah' => 1,
            'edu_sd' => 5,
            'edu_s3' => 2,
        ]);

        $response->assertCreated();

        $this->assertDatabaseHas('surveys', [
            'survey_type' => 'ipk',
            'period' => '2026-Q4',
            'edu_tidak_sekolah' => 1,
            'edu_sd' => 5,
            'edu_s3' => 2,
        ]);
        $this->assertDatabaseHas('surveys', ['id' => $response->json('data.id'), 'edu_smp' => null]);
    }

    public function test_staff_humas_cannot_access_surveys(): void
    {
        $staff = $this->staffHumas();
        $survey = Survey::factory()->create();

        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/admin/surveys')->assertForbidden();

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/admin/surveys', [
                'survey_type' => 'skm',
                'period' => '2025',
                'score' => 3.9,
            ])
            ->assertForbidden();

        $this->actingAs($staff, 'sanctum')->putJson("/api/v1/admin/surveys/{$survey->id}", ['score' => 4.2])->assertForbidden();
        $this->actingAs($staff, 'sanctum')->deleteJson("/api/v1/admin/surveys/{$survey->id}")->assertForbidden();
    }

    public function test_unauthenticated_user_cannot_access_surveys(): void
    {
        $this->getJson('/api/v1/admin/surveys')->assertUnauthorized();
    }

    public function test_update_partial_male_exceeding_total_returns_422(): void
    {
        $survey = Survey::factory()->create([
            'survey_type' => 'skm',
            'period' => '2026-P1',
            'respondents_total' => 100,
            'respondents_male' => 40,
            'respondents_female' => 60,
        ]);

        $this->actingAs($this->adminIt(), 'sanctum')
            ->putJson("/api/v1/admin/surveys/{$survey->id}", ['respondents_male' => 90])
            ->assertUnprocessable();
    }

    public function test_update_score_above_max_score_returns_422(): void
    {
        $survey = Survey::factory()->create([
            'survey_type' => 'ipk',
            'period' => '2026-P2',
            'score' => 80.0,
            'max_score' => 100.0,
        ]);

        $this->actingAs($this->adminIt(), 'sanctum')
            ->putJson("/api/v1/admin/surveys/{$survey->id}", ['score' => 120.0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['score']);
    }

    public function test_store_duplicate_type_period_returns_422(): void
    {
        Survey::factory()->create(['survey_type' => 'spkp', 'period' => '2026-D1']);

        $this->actingAs($this->adminIt(), 'sanctum')
            ->postJson('/api/v1/admin/surveys', [
                'survey_type' => 'spkp',
                'period' => '2026-D1',
                'score' => 4.0,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['period']);
    }

    public function test_update_duplicate_type_period_returns_422(): void
    {
        Survey::factory()->create(['survey_type' => 'skm', 'period' => '2026-U1']);
        $other = Survey::factory()->create(['survey_type' => 'skm', 'period' => '2026-U2']);

        $this->actingAs($this->adminIt(), 'sanctum')
            ->putJson("/api/v1/admin/surveys/{$other->id}", ['period' => '2026-U1'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['period']);
    }

    /**
     * Gate::before(false) denies EVERY ability, so this proves destroy()
     * consults authorization at all (403 + row survives) — not what the
     * policy itself returns. The policy permits both tiers by design
     * (pinned below); a loosened delete() would be behaviorally identical,
     * while an unwired guard would return 204 and fail this test.
     */
    public function test_policy_denial_returns_403_on_destroy(): void
    {
        Gate::before(fn () => false);

        $survey = Survey::factory()->create();

        $this->actingAs($this->adminIt(), 'sanctum')
            ->deleteJson("/api/v1/admin/surveys/{$survey->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('surveys', ['id' => $survey->id]);

        // Both tiers are authorized by design (routes/api.php applies no
        // extra role middleware to surveys CRUD).
        $policy = new SurveyPolicy;
        $this->assertTrue($policy->delete($this->adminIt(), $survey));
        $this->assertTrue($policy->delete($this->staffHumas(), $survey));
    }
}
