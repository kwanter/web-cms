<?php

namespace Database\Factories;

use App\Models\Survey;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Survey>
 */
class SurveyFactory extends Factory
{
    public function definition(): array
    {
        return [
            'survey_type' => fake()->randomElement(['kmz', 'ikm', 'ikmpp']),
            'period' => '2024',
            'score' => mt_rand(250, 500) / 100,
            'link_detail' => fake()->url(),
            'summary' => fake()->sentence(),
        ];
    }
}
