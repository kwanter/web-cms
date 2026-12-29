<?php

namespace App\Services;

use App\Http\Resources\Api\V1\Public\PublicGalleryItemResource;
use App\Http\Resources\Api\V1\Public\PublicSippScheduleResource;
use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\GalleryItem;
use App\Models\HomepageSlide;
use App\Models\IntegrationRun;
use App\Models\Menu;
use App\Models\PersonnelProfile;
use App\Models\Post;
use App\Models\RssItem;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\Survey;
use App\Models\YoutubeItem;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Visitors\VisitorStatsService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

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

            return [
                'settings' => $settings,
                'navigation' => $this->navigation('header'),
                'hero' => $this->heroSection($settings),
                'homepage_slider' => $this->homepageSliderSection($settings),
                'latest_topics' => $this->latestTopicsSection(),
                'sidebar' => $this->sidebarSection($settings),
                'statistics' => $this->statisticsSection($settings),
                /** @var array{video_category: string, title: string, media_type: string, file_path: ?string, file_url: string, thumbnail_path: ?string, embed_url: ?string, is_featured: bool, published_at: ?string}[] */
                'gallery' => $this->gallerySection(),
                'surveys' => $this->surveysSection(),
                'integrations' => $this->integrationsSection(),
            ];
        });

        $payload['visitor_stats'] = $this->visitorStatsService->snapshot();

        return $payload;
    }

    /**
     * Section builders: each returns one Homepage Payload section
     * (see CONTEXT.md). Public so each section is testable in isolation;
     * make() composes them under a single cache entry.
     */

    /**
     * @param  Collection<string, mixed>  $settings
     * @return array{title: string, tagline: mixed, image: mixed, quick_links: Collection<int, Application>}
     */
    public function heroSection(Collection $settings): array
    {
        return [
            'title' => $settings->get('hero_title', 'Melayani Transparan, Akuntabel, dan Responsif'),
            'tagline' => $settings->get('tagline'),
            'image' => $settings->get('hero_image'),
            'quick_links' => Application::homepageQuickLinks()->each(function (Application $service): void {
                $thumbnail = $service->serviceThumbnailPath();
                if ($thumbnail !== null && Storage::disk('public')->exists($thumbnail)) {
                    $service->banner_path = $thumbnail;
                }
            }),
        ];
    }

    /**
     * @param  Collection<string, mixed>  $settings
     * @return array{autoplay: bool, interval_ms: int, items: list<array{id: int, image_url: string, image_alt: string, title: string, description: string, button_label: ?string, button_url: ?string}>}
     *
     * @scramble-return array{autoplay: bool, interval_ms: int, items: list<array{id: int, image_url: string, image_alt: string, title: string, description: string, button_label: string|null, button_url: string|null}>}
     */
    public function homepageSliderSection(Collection $settings): array
    {
        $slides = HomepageSlide::query()
            ->where('is_active', true)
            ->whereHas('mediaFile', function (Builder $query): void {
                $query->where('disk', 'public')
                    ->whereIn('mime_type', ['image/jpeg', 'image/png', 'image/webp']);
            })
            ->with('mediaFile')
            ->get();

        $items = [];
        foreach ($slides as $slide) {
            $mediaFile = $slide->mediaFile;
            if ($mediaFile === null) {
                // The media row can be hard-deleted between slide selection and eager loading.
                continue;
            }

            $items[] = [
                'id' => (int) $slide->id,
                'image_url' => $mediaFile->url,
                'image_alt' => $slide->image_alt,
                'title' => $slide->title,
                'description' => $slide->description,
                'button_label' => $slide->button_label,
                'button_url' => $slide->button_url,
            ];
        }

        return [
            'autoplay' => (bool) $settings->get('homepage_slider_autoplay', false),
            'interval_ms' => (int) $settings->get('homepage_slider_interval_ms', 6000),
            'items' => $items,
        ];
    }

    /**
     * @return array<string, array<int, array<string, mixed>>>
     */
    public function latestTopicsSection(): array
    {
        return [
            'berita' => $this->latestPosts('berita'),
            'kegiatan' => $this->latestPosts('kegiatan'),
            'pengumuman' => $this->latestPosts('pengumuman'),
            'relaas' => $this->latestPosts('relaas'),
            'artikel' => $this->latestPosts('artikel'),
        ];
    }

    /**
     * @param  Collection<string, mixed>  $settings
     * @return array{office_panels: array<int, array{title: string, description: ?string, meta: ?string}>, innovation_banners: Collection<int, Application>, survey_links: Collection<int, Survey>, ucapan: array<int, array<string, mixed>>, achievements: array<int, array<string, mixed>>}
     */
    public function sidebarSection(Collection $settings): array
    {
        return [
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
            'innovation_banners' => Application::query()
                ->active()
                ->where('location', 'sidebar')
                ->limit(5)
                ->get(),
            'personnel_profiles' => PersonnelProfile::query()->where('is_active', true)
                ->orderBy('sort_order')->orderBy('id')->get()
                ->map(fn (PersonnelProfile $profile): array => $profile->publicProfile())->all(),
            'survey_links' => Survey::query()->latestByType()->limit(3)->get(),
            'ucapan' => $this->latestPosts('ucapan', 3),
            'achievements' => $this->latestPosts('prestasi', 3),
        ];
    }

    /**
     * @param  Collection<string, mixed>  $settings
     * @return array{highlights: Collection<int, CaseStatistic>}
     */
    public function statisticsSection(Collection $settings): array
    {
        return [
            'highlights' => CaseStatistic::query()
                ->forFilters($settings->get('active_case_period'), null)
                ->withoutTrafficCases()
                ->limit(40)
                ->get(),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function gallerySection(): array
    {
        $videos = [];
        foreach (GalleryItem::VIDEO_CATEGORIES as $category) {
            $item = GalleryItem::query()->public()->ofType('video')
                ->where('video_category', $category)->latest('id')->first();
            if ($item !== null) {
                $videos[] = ['video_category' => $category] + PublicGalleryItemResource::make($item)->resolve();
            }
        }

        return $videos;
    }

    /**
     * @return Collection<int, Survey>
     */
    public function surveysSection(): Collection
    {
        return Survey::query()->latestByType()->limit(3)->get();
    }

    /**
     * @return array{rss_items: Collection<int, RssItem>, youtube_items: Collection<int, YoutubeItem>, sipp_items: array<int, array<string, mixed>>, health: array{rss: ?IntegrationRun, youtube: ?IntegrationRun, sipp: ?IntegrationRun}}
     */
    public function integrationsSection(): array
    {
        $rssItems = collect();
        foreach (IntegrationSettings::rssSources() as $label => $url) {
            $items = RssItem::query()->public()->where('source_url', $url)->limit(5)->get();
            foreach ($items as $item) {
                $item->source_name = (string) $label;
                $rssItems->push($item);
            }
        }

        return [
            'rss_items' => $rssItems,
            'youtube_items' => YoutubeItem::query()->public()->limit(15)->get(),
            'sipp_items' => PublicSippScheduleResource::collection(
                SippSchedule::query()->public()->limit(5)->get()
            )->resolve(),
            'health' => [
                'rss' => IntegrationRun::query()->latestFor('rss')->first(),
                'youtube' => IntegrationRun::query()->latestFor('youtube')->first(),
                'sipp' => IntegrationRun::query()->latestFor('sipp')->first(),
            ],
        ];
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

    public function latestPosts(string $category, int $limit = 6): array
    {
        $query = Post::query()->published();

        if ($category === 'pengumuman') {
            $query->where('post_type', 'post')
                ->where(fn (Builder $posts) => $posts
                    ->where('type_category', $category)
                    ->orWhereHas('categories', fn (Builder $categories) => $categories->where('name', $category)));
        } else {
            $query->where('type_category', $category);
        }

        return $query->with('media')
            ->latest('published_at')
            ->orderByDesc('id')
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
