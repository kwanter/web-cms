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
            'sisa_bulan_lalu' => rand(0, 50),
            'perkara_masuk' => rand(0, 500),
            'putus' => rand(0, 300),
            'minutasi' => rand(0, 300),
            'belum_minutasi' => rand(0, 100),
            'sisa' => rand(0, 100),
        ];
    }
}
