<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\SippSchedule;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SippSchedule>
 */
class SippScheduleFactory extends Factory
{
    public function definition(): array
    {
        $isActive = fake()->boolean(90);

        return [
            'external_id' => fake()->unique()->numerify('SIPP-#####'),
            'hearing_date' => fake()->dateTimeBetween('today', '+14 days')->format('Y-m-d'),
            'hearing_time' => fake()->time('H:i'),
            'case_number' => fake()->numerify('##/Pdt.G/####/PN.TgG'),
            'agenda' => fake()->optional()->sentence(),
            'courtroom' => fake()->optional()->numerify('Ruang Sidang #'),
            'parties_summary' => fake()->optional()->sentence(),
            'source_url' => fake()->url(),
            'raw_payload' => ['hearing_date' => fake()->date(), 'case_number' => fake()->numerify('##/Pdt.G/####/PN.TgG')],
            'is_active' => $isActive,
            'last_seen_at' => $isActive ? now() : now()->subDays(fake()->numberBetween(1, 7)),
            'deactivated_at' => $isActive ? null : now()->subDays(fake()->numberBetween(1, 7)),
        ];
    }
}
