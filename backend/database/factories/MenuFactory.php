<?php

namespace Database\Factories;

use App\Models\Menu;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Menu>
 */
class MenuFactory extends Factory
{
    public function definition(): array
    {
        $label = fake()->words(2, true);

        return [
            'label' => $label,
            'url' => '/'.Str::slug($label),
            'target' => '_self',
            'menu_location' => fake()->randomElement(['header', 'footer']),
            'link_type' => 'custom',
            'route_name' => null,
            'linked_post_id' => null,
            'parent_id' => null,
            'sort_order' => fake()->unique()->randomNumber(),
            'is_active' => true,
        ];
    }
}
