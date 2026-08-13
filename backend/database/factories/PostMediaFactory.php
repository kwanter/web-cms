<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\Post;
use App\Models\PostMedia;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PostMedia>
 */
class PostMediaFactory extends Factory
{
    public function definition(): array
    {
        $mediaType = fake()->randomElement(['image', 'attachment', 'video_embed']);

        return [
            'post_id' => Post::factory(),
            'media_type' => $mediaType,
            'original_name' => fake()->word().'.'.fake()->fileExtension(),
            'title' => fake()->sentence(3),
            'file_path' => $mediaType === 'video_embed' ? null : fake()->filePath(),
            'disk' => 'public',
            'embed_url' => $mediaType === 'video_embed' ? 'https://www.youtube.com/watch?v='.fake()->regexify('[A-Za-z0-9_-]{11}') : null,
            'caption' => fake()->optional()->sentence(),
            'alt_text' => fake()->optional()->sentence(),
            'mime_type' => $mediaType === 'image' ? 'image/jpeg' : ($mediaType === 'attachment' ? 'application/pdf' : null),
            'size' => fake()->optional()->numberBetween(1024, 10485760),
            'sort_order' => fake()->numberBetween(0, 20),
            'sync_to_gallery' => fake()->boolean(),
        ];
    }
}
