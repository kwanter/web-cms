<?php

namespace App\Services;

use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\GalleryItem;
use App\Models\IntegrationRun;
use App\Models\Menu;
use App\Models\Post;
use App\Models\RssItem;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\Survey;
use App\Models\YoutubeItem;
use App\Services\Visitors\VisitorStatsService;
use Illuminate\Support\Facades\Cache;

class HomepageService
{
    private const PAYLOAD_CACHE_KEY = 'homepage:payload';

    private const PAYLOAD_CACHE_TTL = 55;

    public function __construct(
        private readonly VisitorStatsService $visitorStatsService,
    ) {}

    public function make(): array
    {
        $payload = Cache::remember(self::PAYLOAD_CACHE_KEY, self::PAYLOAD_CACHE_TTL, function (): array {
            $settings = Setting::publicMap();
            $sidebarApplications = Application::query()
                ->active()
                ->where('location', 'sidebar')
                ->limit(5)
                ->get();

            return [
                'settings' => $settings,
                'navigation' => $this->navigation('header'),
                'hero' => [
                    'title' => $settings->get('hero_title', 'Melayani Transparan, Akuntabel, dan Responsif'),
                    'tagline' => $settings->get('tagline'),
                    'image' => $settings->get('hero_image'),
                    'quick_links' => Application::query()
                        ->active()
                        ->where('location', 'homepage')
                        ->limit(8)
                        ->get(),
                ],
                'latest_topics' => [
                    'berita' => $this->latestPosts('berita'),
                    'pengumuman' => $this->latestPosts('pengumuman'),
                    'relaas' => $this->latestPosts('relaas'),
                ],
                'sidebar' => [
                    'office_panels' => array_values(array_filter([
                        $this->makeSidebarPanel(
                            'Jam Pelayanan',
                            $settings->get('office_hours_text', $settings->get('service_hours')),
                            $settings->get('service_hours')
                        ),
                        $this->makeSidebarPanel(
                            'Catatan Layanan',
                            $settings->get('sidebar_notes'),
                            $settings->get('wa_number') ? 'WhatsApp Humas: +'.ltrim((string) $settings->get('wa_number'), '+') : null
                        ),
                    ])),
                    'innovation_banners' => $sidebarApplications,
                    'survey_links' => Survey::query()->latestByType()->limit(3)->get(),
                    'ucapan' => $this->latestPosts('ucapan', 3),
                    'achievements' => $this->latestPosts('prestasi', 3),
                ],
                'statistics' => [
                    'highlights' => CaseStatistic::query()
                        ->forFilters($settings->get('active_case_period'), null)
                        ->withoutTrafficCases()
                        ->limit(40)
                        ->get(),
                ],
                'gallery' => GalleryItem::query()->public()->limit(8)->get(),
                'surveys' => Survey::query()->latestByType()->limit(3)->get(),
                'integrations' => [
                    'rss_items' => RssItem::query()->public()->limit(5)->get(),
                    'youtube_items' => YoutubeItem::query()->public()->limit(15)->get(),
                    'sipp_items' => SippSchedule::query()->public()->limit(5)->get(),
                    'health' => [
                        'rss' => IntegrationRun::query()->latestFor('rss')->first(),
                        'youtube' => IntegrationRun::query()->latestFor('youtube')->first(),
                        'sipp' => IntegrationRun::query()->latestFor('sipp')->first(),
                    ],
                ],
            ];
        });

        $payload['visitor_stats'] = $this->visitorStatsService->snapshot();

        return $payload;
    }

    public function navigation(string $location): array
    {
        return Menu::query()
            ->forLocation($location)
            ->whereNull('parent_id')
            ->with('children')
            ->get()
            ->map(fn (Menu $menu): array => $this->serializeMenu($menu))
            ->all();
    }

    public function latestPosts(string $category, int $limit = 5): array
    {
        return Post::query()
            ->published()
            ->where('type_category', $category)
            ->with('media')
            ->latest('published_at')
            ->limit($limit)
            ->get()
            ->toArray();
    }

    protected function serializeMenu(Menu $menu): array
    {
        $children = $menu->children
            ->where('is_active', true)
            ->sortBy('sort_order')
            ->values()
            ->map(fn (Menu $child): array => $this->serializeMenu($child))
            ->all();

        return [
            'label' => $menu->label,
            'url' => $menu->url,
            'target' => $menu->target ?: '_self',
            'children' => $children,
        ];
    }

    protected function makeSidebarPanel(string $title, ?string $description, ?string $meta = null): ?array
    {
        if (blank($description) && blank($meta)) {
            return null;
        }

        return [
            'title' => $title,
            'description' => $description,
            'meta' => $meta,
        ];
    }
}
