<?php

namespace Database\Factories;

use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\MediaFile>
 */
class MediaFileFactory extends Factory
{
    protected $model = MediaFile::class;

    public function definition(): array
    {
        return [
            'filename' => $this->faker->uuid() . '.' . $this->faker->fileExtension(),
            'original_name' => $this->faker->words(3, true) . '.' . $this->faker->fileExtension(),
            'mime_type' => $this->faker->mimeType(),
            'size' => $this->faker->numberBetween(1024, 10485760),
            'disk' => 'public',
            'path' => 'media/' . $this->faker->uuid() . '.' . $this->faker->fileExtension(),
            'uploaded_by' => User::factory(),
            'alt_text' => $this->faker->optional()->sentence(),
            'description' => $this->faker->optional()->text(),
            'is_favorite' => false,
        ];
    }
}
