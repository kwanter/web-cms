<?php

namespace Database\Factories;

use App\Models\VisitorEvent;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<VisitorEvent>
 */
class VisitorEventFactory extends Factory
{
    public function definition(): array
    {
        return [
            'session_hash' => hash('sha256', Str::random(40)),
            'path' => '/'.fake()->slug(),
            'ip_address' => fake()->localIpv4(),
            'user_agent' => fake()->userAgent(),
            'referer' => fake()->optional()->url(),
            'visited_at' => fake()->dateTimeBetween('-1 month', 'now'),
        ];
    }
}
