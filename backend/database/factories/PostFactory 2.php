<?php

namespace Database\Factories;

use App\Models\Post;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Post>
 */
class PostFactory extends Factory
{
    public function definition(): array
    {
        $title = fake()->sentence(fake()->numberBetween(5, 8));
        $postType = fake()->randomElement(['post', 'page']);
        $status = fake()->randomElement(['draft', 'published']);

        return [
            'title' => $title,
            'slug' => Str::slug($title) . '-' . fake()->unique()->randomNumber(5),
            'excerpt' => fake()->sentence(),
            'content' => collect(fake()->paragraphs(3))
                ->map(fn (string $p): string => "<p>{$p}</p>")
                ->implode(''),
            'post_type' => $postType,
            'type_category' => $postType === 'post'
                ? fake()->randomElement(['berita', 'pengumuman', 'prestasi', 'maklumat', 'lelang', 'relaas'])
                : null,
            'status' => $status,
            'author_id' => null,
            'featured_image_path' => null,
            'featured_image_disk' => 'public',
            'video_url' => null,
            'sync_to_gallery' => false,
            'is_featured' => false,
            'seo_title' => null,
            'seo_description' => null,
            'published_at' => $status === 'published' ? now()->subDays(rand(1, 30)) : null,
            'media_items' => [],
        ];
    }
}
