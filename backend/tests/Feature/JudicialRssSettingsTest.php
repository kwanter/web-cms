<?php

namespace Tests\Feature;

use App\Models\Setting;
use App\Services\Integrations\IntegrationSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class JudicialRssSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_sources_are_initialized_in_the_approved_six_panel_order(): void
    {
        $this->assertSame([
            'Berita Mahkamah Agung RI', 'Berita Badilum',
            'Pengumuman Mahkamah Agung RI', 'Pengumuman Badilum',
            'Berita PT Samarinda', 'Pengumuman PT Samarinda',
        ], array_keys(IntegrationSettings::rssSources()));
        $this->assertDatabaseHas('settings', ['key' => 'rss_sources', 'is_public' => true]);
    }

    public function test_legacy_announcement_labels_are_made_explicit(): void
    {
        Setting::query()->where('key', 'rss_sources')->update(['value' => json_encode([
            'Mahkamah Agung' => 'https://rss.pt-yogyakarta.go.id/?maripengumuman',
            'Badilum' => 'https://rss.pt-yogyakarta.go.id/?badilumpengumuman',
        ])]);
        $migration = require database_path('migrations/2026_10_25_000002_expand_judicial_feed_sources.php');
        $migration->up();

        $this->assertSame([
            'Berita Mahkamah Agung RI', 'Berita Badilum',
            'Pengumuman Mahkamah Agung RI', 'Pengumuman Badilum',
            'Berita PT Samarinda', 'Pengumuman PT Samarinda',
        ], array_keys(IntegrationSettings::rssSources()));
    }

    public function test_initialization_preserves_custom_labels_urls_and_extra_sources(): void
    {
        Setting::query()->where('key', 'rss_sources')->update(['value' => json_encode([
            'MA label khusus' => 'https://rss.pt-yogyakarta.go.id/?mari',
            'Pengumuman Badilum' => 'https://court.example/custom.xml',
            'Pengumuman MA lama' => 'https://rss.pt-yogyakarta.go.id/?maripengumuman',
            'Sumber tambahan' => 'https://court.example/extra.xml',
        ])]);
        $migration = require database_path('migrations/2026_10_25_000002_expand_judicial_feed_sources.php');
        $migration->up();
        $sources = IntegrationSettings::rssSources();

        $this->assertSame('MA label khusus', array_key_first($sources));
        $this->assertSame('https://court.example/custom.xml', $sources['Pengumuman Badilum']);
        $this->assertArrayHasKey('Pengumuman MA lama', $sources);
        $this->assertSame('https://court.example/extra.xml', $sources['Sumber tambahan']);
        $migration->up();
        $this->assertSame($sources, IntegrationSettings::rssSources());
    }
}
