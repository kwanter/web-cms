<?php

namespace App\Support\Integrations;

use App\Models\Setting;

class IntegrationSettings
{
    public static function rssSources(): array
    {
        $sources = Setting::value('rss_sources', [
            'Mahkamah Agung' => 'https://www.mahkamahagung.go.id/id/feed/berita',
            'Badilum' => 'https://badilum.mahkamahagung.go.id/feed',
        ]);

        return is_array($sources) ? array_filter($sources) : [];
    }

    public static function youtubeFeedUrl(): string
    {
        return (string) Setting::value(
            'youtube_feed_url',
            'https://www.youtube.com/feeds/videos.xml?channel_id=UCxfoRjLZ1v7pFv5bL5arP8Q'
        );
    }

    public static function sippScheduleUrl(): string
    {
        return (string) Setting::value(
            'sipp_schedule_url',
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang'
        );
    }

    public static function toggles(): array
    {
        $toggles = Setting::value('integration_toggles', [
            'rss' => true,
            'youtube' => true,
            'sipp' => true,
        ]);

        if (! is_array($toggles)) {
            return [];
        }

        return collect($toggles)
            ->map(fn ($value) => filter_var($value, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE) ?? (bool) $value)
            ->all();
    }
}
