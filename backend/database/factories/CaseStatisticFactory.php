<?php

namespace Database\Factories;

use App\Models\CaseStatistic;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CaseStatistic>
 */
class CaseStatisticFactory extends Factory
{
    public function definition(): array
    {
        return [
            'period' => fake()->randomElement(['2024', '2023', '2022']),
            'case_type' => fake()->randomElement(['perdata', 'pidana']),
            'classification' => fake()->randomElement(['masuk', 'putus', 'sisa']),
            'count' => rand(10, 500),
        ];
    }
}
