<?php

namespace Database\Factories;

use App\Models\Setting;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Setting>
 */
class SettingFactory extends Factory
{
    public function definition(): array
    {
        return [
            'group' => fake()->randomElement(['general', 'footer', 'sidebar', 'maklumat', 'integrations']),
            'key' => Str::slug(fake()->unique()->words(2, true), '_'),
            'value' => fake()->sentence(),
            'is_public' => true,
        ];
    }
}
