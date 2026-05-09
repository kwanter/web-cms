<?php

namespace Tests\Feature;

use App\Models\Menu;
use App\Models\Post;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class PublicApiTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(DatabaseSeeder::class);
    }

    public function test_homepage_payload_contains_expected_sections(): void
    {
        $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->assertJsonStructure([
                'settings',
                'navigation',
                'hero' => ['title', 'tagline', 'image', 'quick_links'],
                'latest_topics',
                'sidebar' => ['office_panels', 'innovation_banners', 'survey_links', 'ucapan', 'achievements'],
                'statistics' => ['highlights'],
                'gallery',
                'surveys',
                'visitor_stats' => ['total', 'today', 'week', 'month'],
                'integrations' => ['rss_items', 'youtube_items', 'sipp_items'],
            ]);
    }

    public function test_navigation_endpoint_serializes_nested_children_and_targets(): void
    {
        $parent = Menu::query()->create([
            'label' => 'Layanan Digital',
            'url' => '/aplikasi',
            'target' => '_self',
            'menu_location' => 'header',
            'link_type' => 'route',
            'sort_order' => 20,
            'is_active' => true,
        ]);

        Menu::query()->create([
            'parent_id' => $parent->id,
            'label' => 'Portal Eksternal',
            'url' => 'https://example.test',
            'target' => '_blank',
            'menu_location' => 'header',
            'link_type' => 'external',
            'sort_order' => 1,
            'is_active' => true,
        ]);

        $header = collect($this->signedGetJson('/api/v1/public/navigation')
            ->assertOk()
            ->json('header'));

        $menu = $header->firstWhere('label', 'Layanan Digital');

        $this->assertNotNull($menu);
        $this->assertSame('/aplikasi', $menu['url']);
        $this->assertSame('_self', $menu['target']);
        $this->assertSame('Portal Eksternal', $menu['children'][0]['label']);
        $this->assertSame('_blank', $menu['children'][0]['target']);
    }

    public function test_post_listing_filters_unpublished_content(): void
    {
        Post::query()->create([
            'title' => 'Hidden draft',
            'slug' => 'hidden-draft',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);

        $response = $this->signedGetJson('/api/v1/public/posts?category=berita')
            ->assertOk()
            ->json('data');

        $this->assertNotEmpty($response);
        $this->assertFalse(collect($response)->contains(fn (array $item): bool => $item['slug'] === 'hidden-draft'));
    }

    public function test_search_returns_mixed_content_types(): void
    {
        $this->signedGetJson('/api/v1/public/search?q=PTSP')
            ->assertOk()
            ->assertJsonPath('query', 'PTSP')
            ->assertJsonCount(1, 'results')
            ->assertJsonPath('results.0.type', 'application');
    }
}
