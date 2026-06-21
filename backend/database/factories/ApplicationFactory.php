<?php

namespace Database\Factories;

use App\Models\Application;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Application>
 */
class ApplicationFactory extends Factory
{
    public function definition(): array
    {
        $name = fake()->words(2, true);

        return [
            'name' => $name,
            'slug' => Str::slug($name),
            'description' => fake()->sentence(),
            'url_link' => fake()->url(),
            'icon_path' => null,
            'banner_path' => null,
            'disk' => 'public',
            'category' => fake()->randomElement(['mahkamah_agung', 'pn', 'layanan', 'inovasi_internal']),
            'location' => fake()->randomElement(['homepage', 'sidebar']),
            'sort_order' => fake()->unique()->randomNumber(),
            'is_active' => true,
        ];
    }
}
