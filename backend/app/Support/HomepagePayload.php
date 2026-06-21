<?php

namespace App\Support;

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
use App\Models\VisitorStat;
use App\Models\YoutubeItem;
use App\Support\Visitors\VisitorStatsService;
use Illuminate\Support\Facades\Cache;

class HomepagePayload
{
    public static function make(): array
    {
        $payload = Cache::remember('homepage:payload', 55, function (): array {
            $settings = Setting::publicMap();
            $sidebarApplications = Application::query()
                ->active()
                ->where('location', 'sidebar')
                ->limit(5)
                ->get();

            return [
                'settings' => $settings,
                'navigation' => self::navigation('header'),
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
                    'berita' => self::latestPosts('berita'),
                    'pengumuman' => self::latestPosts('pengumuman'),
                    'relaas' => self::latestPosts('relaas'),
                ],
                'sidebar' => [
                    'office_panels' => array_values(array_filter([
                        self::makeSidebarPanel(
                            'Jam Pelayanan',
                            $settings->get('office_hours_text', $settings->get('service_hours')),
                            $settings->get('service_hours')
                        ),
                        self::makeSidebarPanel(
                            'Catatan Layanan',
                            $settings->get('sidebar_notes'),
                            $settings->get('wa_number') ? 'WhatsApp Humas: +'.ltrim((string) $settings->get('wa_number'), '+') : null
                        ),
                    ])),
                    'innovation_banners' => $sidebarApplications,
                    'survey_links' => Survey::query()->latestByType()->limit(3)->get(),
                    'ucapan' => self::latestPosts('ucapan', 3),
                    'achievements' => self::latestPosts('prestasi', 3),
                ],
                'statistics' => [
                    'highlights' => CaseStatistic::query()
                        ->forFilters($settings->get('active_case_period'), null)
                        ->limit(40)
                        ->get(),
                ],
                'gallery' => GalleryItem::query()->public()->limit(8)->get(),
                'surveys' => Survey::query()->latestByType()->limit(3)->get(),
                'visitor_stats' => self::storedVisitorStats(),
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

        $payload['visitor_stats'] = app(VisitorStatsService::class)->snapshot();

        return $payload;
    }

    public static function navigation(string $location): array
    {
        return Menu::query()
            ->forLocation($location)
            ->whereNull('parent_id')
            ->with('children')
            ->get()
            ->map(fn (Menu $menu): array => self::serializeMenu($menu))
            ->all();
    }

    public static function latestPosts(string $category, int $limit = 5): array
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

    protected static function serializeMenu(Menu $menu): array
    {
        $children = $menu->children
            ->where('is_active', true)
            ->sortBy('sort_order')
            ->values()
            ->map(fn (Menu $child): array => self::serializeMenu($child))
            ->all();

        return [
            'label' => $menu->label,
            'url' => $menu->url,
            'target' => $menu->target ?: '_self',
            'children' => $children,
        ];
    }

    protected static function makeSidebarPanel(string $title, ?string $description, ?string $meta = null): ?array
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

    /** @return array{total: int, today: int, week: int, month: int, year: int} */
    protected static function storedVisitorStats(): array
    {
        return [
            'total' => VisitorStat::query()->where('type', 'total')->value('count') ?? 0,
            'today' => VisitorStat::query()->where('type', 'daily')->whereDate('date', today())->value('count') ?? 0,
            'week' => VisitorStat::query()->where('type', 'weekly')->whereDate('date', today()->startOfWeek())->value('count') ?? 0,
            'month' => VisitorStat::query()->where('type', 'monthly')->whereDate('date', today()->startOfMonth())->value('count') ?? 0,
            'year' => VisitorStat::query()->where('type', 'yearly')->whereDate('date', today()->startOfYear())->value('count') ?? 0,
        ];
    }
}
