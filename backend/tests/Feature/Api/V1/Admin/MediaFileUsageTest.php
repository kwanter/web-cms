<?php

namespace Tests\Feature\Api\V1\Admin;

use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Tests\TestCase;

class MediaFileUsageTest extends TestCase
{
    use RefreshDatabase;

    public function test_returns_usage_in_posts_and_pages()
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);
        $slug = 'test-post-media-' . uniqid();
        Post::factory()->create([
            'slug' => $slug,
            'media_items' => [['id' => $file->id, 'title' => 'Test', 'file_path' => '/test.jpg']]
        ]);

        $response = $this->actingAs($user)
            ->getJson("/api/v1/admin/media-files/{$file->id}/usage");

        $response->assertStatus(200);
        $this->assertCount(1, $response->json('usage.posts'));
    }

    public function test_returns_empty_usage_for_unused_files()
    {
        $user = User::factory()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $response = $this->actingAs($user)
            ->getJson("/api/v1/admin/media-files/{$file->id}/usage");

        $response->assertStatus(200);
        $this->assertEmpty($response->json('usage.posts'));
        $this->assertEmpty($response->json('usage.pages'));
    }

    public function test_returns_collection_memberships()
    {
        $user = User::factory()->create();
        $collection = \App\Models\Collection::factory()->create(['created_by' => $user->id]);
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);
        $file->collections()->attach($collection->id);

        $response = $this->actingAs($user)
            ->getJson("/api/v1/admin/media-files/{$file->id}/usage");

        $response->assertStatus(200);
        $this->assertCount(1, $response->json('usage.collections'));
    }
}
