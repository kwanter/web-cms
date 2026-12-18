<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\Post;
use App\Services\HomepageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Per-section coverage for the Homepage Payload builders. Each section is
 * exercised through its own interface with a focused seed — the point of
 * the section split (see CONTEXT.md "Homepage payload").
 */
class HomepageSectionBuildersTest extends TestCase
{
    use RefreshDatabase;

    public function test_hero_section_reads_settings_and_limits_quick_links(): void
    {
        Application::factory()->count(9)->create(['location' => 'homepage', 'is_active' => true]);
        Application::factory()->create(['location' => 'sidebar', 'is_active' => true]);

        $hero = app(HomepageService::class)->heroSection(collect([
            'hero_title' => 'Judul Khusus',
        ]));

        $this->assertSame('Judul Khusus', $hero['title']);
        $this->assertCount(8, $hero['quick_links']);
    }

    public function test_hero_section_falls_back_to_default_title(): void
    {
        $hero = app(HomepageService::class)->heroSection(collect([]));

        $this->assertSame('Melayani Transparan, Akuntabel, dan Responsif', $hero['title']);
    }

    public function test_latest_topics_section_returns_published_posts_per_category(): void
    {
        Post::factory()->count(2)->create([
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'published_at' => now()->subHour(),
        ]);
        Post::factory()->create([
            'post_type' => 'post',
            'type_category' => 'pengumuman',
            'status' => 'draft',
        ]);

        $topics = app(HomepageService::class)->latestTopicsSection();

        $this->assertCount(2, $topics['berita']);
        $this->assertCount(0, $topics['pengumuman']);
        $this->assertCount(0, $topics['relaas']);
    }

    public function test_latest_topics_section_returns_six_latest_published_posts_per_category(): void
    {
        $categories = ['berita', 'kegiatan', 'pengumuman', 'relaas', 'artikel'];
        $expectedIds = [];
        $draftIds = [];
        $tiedAt = now()->subMinutes(10);

        foreach ($categories as $category) {
            $earlier = Post::factory()->count(5)->sequence(fn ($sequence) => [
                'published_at' => now()->subMinutes(70 - $sequence->index),
            ])->create([
                'post_type' => 'post',
                'type_category' => $category,
                'status' => 'published',
            ]);

            $tiedFirst = Post::factory()->create([
                'post_type' => 'post',
                'type_category' => $category,
                'status' => 'published',
                'published_at' => $tiedAt,
            ]);

            $tiedSecond = Post::factory()->create([
                'post_type' => 'post',
                'type_category' => $category,
                'status' => 'published',
                'published_at' => $tiedAt,
            ]);

            $draft = Post::factory()->create([
                'post_type' => 'post',
                'type_category' => $category,
                'status' => 'draft',
            ]);

            $expectedIds[$category] = [
                $tiedSecond->id,
                $tiedFirst->id,
                ...$earlier->sortByDesc('published_at')->take(4)->pluck('id')->all(),
            ];
            $draftIds[$category] = $draft->id;
        }

        $topics = app(HomepageService::class)->latestTopicsSection();

        $this->assertSame($categories, array_keys($topics));

        foreach ($categories as $category) {
            $returnedIds = collect($topics[$category])->pluck('id')->all();

            $this->assertCount(6, $topics[$category]);
            $this->assertSame($expectedIds[$category], $returnedIds);
            $this->assertNotContains($draftIds[$category], $returnedIds);
        }
    }

    public function test_sidebar_section_omits_blank_office_panels_and_limits_lists(): void
    {
        Post::factory()->count(4)->create([
            'post_type' => 'post',
            'type_category' => 'ucapan',
            'status' => 'published',
            'published_at' => now()->subHour(),
        ]);

        $empty = app(HomepageService::class)->sidebarSection(collect([]));
        $this->assertSame([], $empty['office_panels']);
        $this->assertCount(3, $empty['ucapan']);

        $withHours = app(HomepageService::class)->sidebarSection(collect([
            'office_hours_text' => 'Senin–Jumat 08.00–16.00 WITA',
        ]));
        $this->assertCount(1, $withHours['office_panels']);
        $this->assertSame('Jam Pelayanan', $withHours['office_panels'][0]['title']);
    }

    public function test_statistics_section_filters_period_and_traffic_cases(): void
    {
        CaseStatistic::factory()->create([
            'period' => '2026-09',
            'classification' => 'Pidana Umum',
        ]);
        CaseStatistic::factory()->create([
            'period' => '2026-09',
            'classification' => 'Pidana Lalu Lintas',
        ]);
        CaseStatistic::factory()->create([
            'period' => '2026-08',
            'classification' => 'Perdata',
        ]);

        $statistics = app(HomepageService::class)->statisticsSection(collect([
            'active_case_period' => '2026-09',
        ]));

        $this->assertCount(1, $statistics['highlights']);
        $this->assertSame('Pidana Umum', $statistics['highlights']->first()->classification);
    }

    public function test_integrations_section_reports_null_health_on_empty_tables(): void
    {
        $integrations = app(HomepageService::class)->integrationsSection();

        $this->assertSame(['rss', 'youtube', 'sipp'], array_keys($integrations['health']));
        $this->assertNull($integrations['health']['rss']);
        $this->assertCount(0, $integrations['rss_items']);
    }
}
