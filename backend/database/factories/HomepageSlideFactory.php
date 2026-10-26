<?php

namespace Database\Factories;

use App\Models\HomepageSlide;
use App\Models\MediaFile;
use Illuminate\Database\Eloquent\Factories\Factory;

class HomepageSlideFactory extends Factory
{
    protected $model = HomepageSlide::class;

    public function definition(): array
    {
        return [
            'media_file_id' => MediaFile::factory(),
            'image_alt' => fake()->sentence(3),
            'title' => fake()->sentence(4),
            'description' => fake()->paragraph(),
            'button_label' => null,
            'button_url' => null,
            'sort_order' => 0,
            'is_active' => false,
        ];
    }
}
