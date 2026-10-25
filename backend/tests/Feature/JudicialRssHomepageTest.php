<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\RssItem;
use App\Models\Setting;
use App\Services\HomepageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

/**
 * Homepage judicial feed: `integrations.rss_items` must serve up to five
 * items PER configured source (rss_sources setting), grouped in configured
 * order, always under the CURRENT configured label even before a re-sync,
 * and must ignore inactive items plus sources that are no longer
 * configured. The public wire stays one flat rss_items array.
 */
class JudicialRssHomepageTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    private const MA_NEWS = 'https://1.1.1.1/ma/news.json';

    private const BADILUM_NEWS = 'https://1.1.1.1/badilum/news.xml';

    private const REMOVED_SOURCE = 'https://1.1.1.1/sumber-dihapus.xml';

    public function test_returns_five_items_per_configured_source_in_configured_order(): void
    {
        $this->configureSources([
            'Berita MA' => self::MA_NEWS,
            'Pengumuman Badilum' => self::BADILUM_NEWS,
        ]);

        // Newest row is inserted first, so a published-at or insertion
        // ordering both resolve to the same five newest MA items.
        foreach (range(0, 5) as $i) {
            $this->seedItem(self::MA_NEWS, "MA-{$i}", now()->subMinutes($i));
        }
        $this->seedItem(self::BADILUM_NEWS, 'Badilum-0', now()->subMinutes(10));
        $this->seedItem(self::BADILUM_NEWS, 'Badilum-1', now()->subMinutes(11));

        $items = collect(app(HomepageService::class)->integrationsSection()['rss_items']);

        $this->assertSame(
            ['MA-0', 'MA-1', 'MA-2', 'MA-3', 'MA-4', 'Badilum-0', 'Badilum-1'],
            $items->pluck('title')->all(),
        );
        $this->assertSame(
            [self::MA_NEWS, self::MA_NEWS, self::MA_NEWS, self::MA_NEWS, self::MA_NEWS, self::BADILUM_NEWS, self::BADILUM_NEWS],
            $items->pluck('source_url')->all(),
        );
    }

    public function test_configured_source_without_items_stays_empty_and_is_never_backfilled(): void
    {
        $this->configureSources([
            'Berita MA' => self::MA_NEWS,
            'Pengumuman Badilum' => self::BADILUM_NEWS,
        ]);

        $this->seedItem(self::MA_NEWS, 'MA saja', now());
        $this->seedItem(self::MA_NEWS, 'MA juga', now()->subMinute());
        $this->seedItem(self::MA_NEWS, 'MA ketiga', now()->subMinutes(2));

        $items = collect(app(HomepageService::class)->integrationsSection()['rss_items']);

        $this->assertCount(3, $items);
        $this->assertSame(
            [self::MA_NEWS, self::MA_NEWS, self::MA_NEWS],
            $items->pluck('source_url')->all(),
        );
        $this->assertSame(['MA saja', 'MA juga', 'MA ketiga'], $items->pluck('title')->all());
    }

    public function test_uses_the_current_configured_label_over_the_stale_stored_source_name(): void
    {
        $this->configureSources(['Berita MA' => self::MA_NEWS]);

        $item = $this->seedItem(
            self::MA_NEWS,
            'Berita lama',
            now(),
            ['source_name' => 'Nama Label Lama'],
        );

        $items = collect(app(HomepageService::class)->integrationsSection()['rss_items']);

        $this->assertCount(1, $items);
        $this->assertSame('Berita MA', $items->pluck('source_name')->first());

        // The rename is presentation-only: the stored row keeps its stale
        // label until the next sync rewrites it.
        $this->assertDatabaseHas('rss_items', [
            'id' => $item->id,
            'source_name' => 'Nama Label Lama',
        ]);
    }

    public function test_groups_follow_the_configured_order_not_the_insertion_order(): void
    {
        $this->configureSources([
            'Pengumuman Badilum' => self::BADILUM_NEWS,
            'Berita MA' => self::MA_NEWS,
        ]);

        // Inserted MA first, configured Badilum first.
        $this->seedItem(self::MA_NEWS, 'Baris MA', now());
        $this->seedItem(self::BADILUM_NEWS, 'Baris Badilum', now()->subMinute());

        $items = collect(app(HomepageService::class)->integrationsSection()['rss_items']);

        $this->assertSame(
            [self::BADILUM_NEWS, self::MA_NEWS],
            $items->pluck('source_url')->all(),
        );
        $this->assertSame(
            ['Pengumuman Badilum', 'Berita MA'],
            $items->pluck('source_name')->all(),
        );
    }

    public function test_ignores_inactive_items_and_sources_that_are_no_longer_configured(): void
    {
        $this->configureSources(['Berita MA' => self::MA_NEWS]);

        $this->seedItem(self::MA_NEWS, 'Aktif', now()->subMinutes(5));
        $this->seedItem(self::MA_NEWS, 'Nonaktif', now(), ['is_active' => false]);
        $this->seedItem(self::REMOVED_SOURCE, 'Sumber dihapus', now());

        $items = collect(app(HomepageService::class)->integrationsSection()['rss_items']);

        $this->assertSame(['Aktif'], $items->pluck('title')->all());
    }

    public function test_public_wire_keeps_one_flat_rss_items_array_under_configured_labels(): void
    {
        $this->configureSources([
            'Berita MA' => self::MA_NEWS,
            'Pengumuman Badilum' => self::BADILUM_NEWS,
        ]);

        // Inserted in reverse of the configured order to prove the wire
        // follows the setting.
        $this->seedItem(self::BADILUM_NEWS, 'Baris Badilum', now()->subMinute());
        $this->seedItem(self::MA_NEWS, 'Baris MA', now());

        $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->assertJsonCount(2, 'integrations.rss_items')
            ->assertJsonPath('integrations.rss_items.0.source_name', 'Berita MA')
            ->assertJsonPath('integrations.rss_items.0.title', 'Baris MA')
            ->assertJsonPath('integrations.rss_items.1.source_name', 'Pengumuman Badilum')
            ->assertJsonPath('integrations.rss_items.1.title', 'Baris Badilum');
    }

    /**
     * @param  array<string, string>  $sources
     */
    private function configureSources(array $sources): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'rss_sources'],
            [
                'group' => 'integrations',
                'value' => json_encode($sources),
            ],
        );
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function seedItem(string $sourceUrl, string $title, $publishedAt, array $overrides = []): RssItem
    {
        return RssItem::query()->create(array_merge([
            'source_name' => 'Nama Label Lama',
            'source_url' => $sourceUrl,
            'guid' => 'guid-'.Str::uuid(),
            'title' => $title,
            'link_url' => 'https://1.1.1.1/berita/tautan',
            'summary' => 'Ringkasan',
            'published_at' => $publishedAt,
            'is_active' => true,
        ], $overrides));
    }
}
