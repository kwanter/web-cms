<?php

namespace Database\Factories;

use App\Models\GalleryItem;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<GalleryItem>
 */
class GalleryItemFactory extends Factory
{
    public function definition(): array
    {
        $mediaType = fake()->randomElement(['image', 'youtube_embed', 'video_upload']);

        return [
            'title' => fake()->sentence(4),
            'media_type' => $mediaType,
            'file_path' => $mediaType === 'youtube_embed' ? null : 'gallery/test-image.jpg',
            'disk' => 'public',
            'embed_url' => $mediaType === 'youtube_embed'
                ? 'https://www.youtube.com/embed/'.fake()->regexify('[a-zA-Z0-9_-]{11}')
                : null,
            'thumbnail_path' => null,
            'source_post_id' => null,
            'is_featured' => false,
            'published_at' => now()->subDays(rand(1, 30)),
            'sort_order' => rand(0, 10),
            'is_active' => true,
        ];
    }
}
