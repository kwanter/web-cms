<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\RssItem;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<RssItem>
 */
class RssItemFactory extends Factory
{
    public function definition(): array
    {
        return [
            'source_name' => fake()->company(),
            'source_url' => fake()->url(),
            'guid' => fake()->unique()->url(),
            'title' => fake()->sentence(6),
            'link_url' => fake()->url(),
            'summary' => fake()->optional()->paragraph(),
            'published_at' => fake()->optional()->dateTimeBetween('-1 year', 'now'),
            'is_active' => fake()->boolean(80),
        ];
    }
}
