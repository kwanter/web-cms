<?php

namespace Tests\Feature;

use App\Models\Setting;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class JudicialRssSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_seeding_preserves_operator_source_names_urls_and_order(): void
    {
        $sources = [
            'Berita PT Nama Baru' => 'https://court.example/news',
            'Pengumuman PT Nama Baru' => 'https://court.example/announcements',
        ];
        Setting::query()->where('key', 'rss_sources')->update([
            'value' => json_encode($sources, JSON_THROW_ON_ERROR),
        ]);

        $this->seed(DatabaseSeeder::class);

        $this->assertSame($sources, Setting::value('rss_sources'));
        $this->assertSame(1, Setting::query()->where('key', 'rss_sources')->count());
    }

    public function test_seeding_an_unconfigured_database_initializes_six_sources_in_order(): void
    {
        Setting::query()->where('key', 'rss_sources')->delete();

        $this->seed(DatabaseSeeder::class);

        $sources = Setting::value('rss_sources');
        $this->assertSame([
            'Berita Mahkamah Agung RI', 'Berita Badilum',
            'Pengumuman Mahkamah Agung RI', 'Pengumuman Badilum',
            'Berita PT Samarinda', 'Pengumuman PT Samarinda',
        ], array_keys($sources));
        $this->assertStringContainsString('categories=3', $sources['Berita PT Samarinda']);
        $this->assertStringContainsString('categories=4', $sources['Pengumuman PT Samarinda']);

        $this->seed(DatabaseSeeder::class);
        $this->assertSame($sources, Setting::value('rss_sources'));
    }

    public function test_seeding_does_not_reenable_deliberately_empty_sources(): void
    {
        Setting::query()->where('key', 'rss_sources')->update(['value' => '{}']);

        $this->seed(DatabaseSeeder::class);

        $this->assertSame([], Setting::value('rss_sources'));
    }
}
