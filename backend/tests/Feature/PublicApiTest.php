<?php

namespace Tests\Feature;

use App\Models\Menu;
use App\Models\Post;
use App\Models\Setting;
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
                'latest_topics' => ['berita', 'kegiatan', 'pengumuman', 'relaas', 'artikel'],
                'sidebar' => ['office_panels', 'innovation_banners', 'survey_links', 'ucapan', 'achievements'],
                'statistics' => ['highlights'],
                'gallery',
                'surveys',
                'visitor_stats' => ['total', 'today', 'week', 'month'],
                'integrations' => ['rss_items', 'youtube_items', 'sipp_items'],
            ]);
    }

    public function test_homepage_payload_exposes_public_maklumat_image_settings(): void
    {
        $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->assertJsonPath('settings.maklumat_publik_image', '/assets/quick-maklumat.jpg')
            ->assertJsonPath('settings.maklumat_informasi_image', '/assets/quick-informasi-perkara.jpg');
    }

    public function test_homepage_payload_exposes_ketua_greeting_settings(): void
    {
        $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->assertJsonPath('settings.ketua_greeting_enabled', true)
            ->assertJsonPath('settings.ketua_greeting_title', 'Pengantar Ketua')
            ->assertJsonPath('settings.ketua_greeting_subtitle', 'Pengadilan Negeri Tanah Grogot')
            ->assertJsonPath('settings.ketua_greeting_name', 'Ketua Pengadilan Negeri Tanah Grogot')
            ->assertJsonPath('settings.ketua_greeting_role', 'Ketua Pengadilan Negeri Tanah Grogot')
            ->assertJsonPath('settings.ketua_greeting_image', '')
            ->assertJsonPath('settings.ketua_greeting_href', '/halaman/pengantar-ketua');
    }

    /**
     * Regression: the hero_image settings row only came into existence through
     * the Filament form, so most databases never had it. The admin settings
     * form renders existing rows only, which left the homepage hero image
     * permanently pinned to the static fallback asset.
     */
    public function test_homepage_seeds_a_default_hero_image_setting(): void
    {
        $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->assertJsonPath('settings.hero_image', '/assets/hero-cleaner.jpg')
            ->assertJsonPath('hero.image', '/assets/hero-cleaner.jpg');
    }

    public function test_homepage_hero_image_follows_the_public_setting(): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'hero_image'],
            ['group' => 'general', 'value' => '/storage/hero/portrait.jpg', 'is_public' => true],
        );

        $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->assertJsonPath('settings.hero_image', '/storage/hero/portrait.jpg')
            ->assertJsonPath('hero.image', '/storage/hero/portrait.jpg');
    }

    public function test_pengantar_ketua_page_is_seeded_and_publicly_available(): void
    {
        $this->signedGetJson('/api/v1/public/pages/pengantar-ketua')
            ->assertOk()
            ->assertJsonPath('page.slug', 'pengantar-ketua')
            ->assertJsonPath('page.post_type', 'page')
            ->assertJsonPath('page.status', 'published')
            ->assertJsonPath('page.title', 'Pengantar Ketua Pengadilan Negeri Tanah Grogot');
    }

    public function test_pengantar_ketua_menu_item_is_seeded(): void
    {
        $this->signedGetJson('/api/v1/public/navigation')
            ->assertOk()
            ->assertJsonFragment([
                'label' => 'Pengantar Ketua',
                'url' => '/halaman/pengantar-ketua',
                'target' => '_self',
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
            'url' => 'https://1.1.1.1',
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

    public function test_post_listing_category_filter_excludes_drafts_with_relational_category(): void
    {
        $draft = Post::query()->create([
            'title' => 'Relational Draft',
            'slug' => 'relational-draft',
            'post_type' => 'post',
            'type_category' => 'pengumuman',
            'status' => 'draft',
            'published_at' => now()->addDays(3),
        ]);
        // Attach a relational category named "berita" — must NOT leak via orWhereHas
        $draft->syncTaxonomy(['berita'], []);

        $response = $this->signedGetJson('/api/v1/public/posts?category=berita')
            ->assertOk()
            ->json('data');

        $this->assertFalse(
            collect($response)->contains(fn (array $item): bool => $item['slug'] === 'relational-draft'),
            'Draft post leaked into public listing via relational category filter',
        );
    }

    public function test_search_returns_mixed_content_types(): void
    {
        $this->signedGetJson('/api/v1/public/search?q=PTSP')
            ->assertOk()
            ->assertJsonPath('query', 'PTSP')
            ->assertJsonCount(1, 'results')
            ->assertJsonPath('results.0.type', 'application');
    }

    public function test_search_matches_post_columns_and_excludes_drafts(): void
    {
        Post::query()->create([
            'title' => 'Unrelated headline',
            'slug' => 'unrelated-headline',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'published_at' => now()->subDay(),
            'excerpt' => 'Ringkasan mengandung zqxjmarker',
            'content' => '<p>Isi tidak related.</p>',
        ]);

        // Draft matching the same term via content — must never surface
        Post::query()->create([
            'title' => 'Judul lain',
            'slug' => 'judul-lain',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
            'published_at' => now()->addDays(3),
            'content' => 'Draft rahasia mengandung zqxjmarker',
        ]);

        // Empty q short-circuits to empty results
        $this->signedGetJson('/api/v1/public/search?q=')
            ->assertOk()
            ->assertJsonPath('query', '')
            ->assertJsonCount(0, 'results');

        // Excerpt-only match on the published post; draft content match excluded
        $this->signedGetJson('/api/v1/public/search?q=zqxjmarker')
            ->assertOk()
            ->assertJsonCount(1, 'results')
            ->assertJsonPath('results.0.slug', 'unrelated-headline');
    }

    public function test_public_homepage_uses_relaxed_public_read_rate_limit(): void
    {
        for ($i = 0; $i < 61; $i++) {
            $this->signedGetJson('/api/v1/public/homepage')
                ->assertOk();
        }
    }

    public function test_public_search_keeps_strict_rate_limit(): void
    {
        for ($i = 0; $i < 30; $i++) {
            $this->signedGetJson('/api/v1/public/search?q=PTSP')
                ->assertOk();
        }

        $this->signedGetJson('/api/v1/public/search?q=PTSP')
            ->assertTooManyRequests();
    }

    public function test_public_visitors_keeps_strict_rate_limit(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->signedPostJson('/api/v1/public/visitors', [
                'path' => '/',
            ])->assertAccepted();
        }

        $this->signedPostJson('/api/v1/public/visitors', [
            'path' => '/',
        ])->assertTooManyRequests();
    }

    public function test_public_visitors_rejects_unsigned_post(): void
    {
        // Every other beacon test goes through signedPostJson, so this pins
        // the fail-closed path itself: no signature headers -> 401 before any
        // controller work (ValidateApiSignature, phpunit forces a real secret).
        $this->postJson('/api/v1/public/visitors', ['path' => '/'])
            ->assertUnauthorized();
    }
}
