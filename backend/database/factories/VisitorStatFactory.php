<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\VisitorStat;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<VisitorStat>
 */
class VisitorStatFactory extends Factory
{
    public function definition(): array
    {
        return [
            'date' => fake()->unique()->dateTimeBetween('-30 days', 'today')->format('Y-m-d'),
            'count' => fake()->numberBetween(0, 1000),
            'type' => fake()->randomElement(['daily', 'weekly', 'monthly', 'yearly', 'total']),
        ];
    }
}
