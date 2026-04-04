<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Application;
use App\Models\GalleryItem;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardStatsTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create([
            'role' => 'admin_it',
        ]);
    }

    public function test_stats_returns_counts(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->count(3)->create([
            'post_type' => 'post',
            'status' => 'published',
        ]);
        Post::factory()->count(2)->create([
            'post_type' => 'post',
            'status' => 'draft',
        ]);
        Post::factory()->count(1)->create([
            'post_type' => 'post',
            'status' => 'scheduled',
        ]);
        Post::factory()->count(4)->create([
            'post_type' => 'page',
            'status' => 'published',
        ]);
        GalleryItem::factory()->count(5)->create();
        Application::factory()->count(6)->create([
            'category' => 'layanan',
        ]);

        $response = $this->getJson('/api/v1/admin/dashboard/stats');

        $response->assertOk()
            ->assertJson([
                'posts_count' => 6,
                'posts_draft' => 2,
                'posts_published' => 3,
                'posts_scheduled' => 1,
                'pages_count' => 4,
                'gallery_count' => 5,
                'applications_count' => 6,
            ])
            ->assertJsonStructure([
                'recent_posts' => [
                    '*' => ['id', 'title', 'slug', 'status', 'published_at'],
                ],
            ]);
    }

    public function test_stats_requires_authentication(): void
    {
        $response = $this->getJson('/api/v1/admin/dashboard/stats');

        $response->assertUnauthorized();
    }

    public function test_stats_recent_posts_returns_latest_five(): void
    {
        $this->actingAs($this->admin, 'sanctum');

        Post::factory()->count(7)->create([
            'post_type' => 'post',
            'status' => 'published',
        ]);

        $response = $this->getJson('/api/v1/admin/dashboard/stats');

        $response->assertOk();
        $this->assertCount(5, $response->json('recent_posts'));
    }
}
