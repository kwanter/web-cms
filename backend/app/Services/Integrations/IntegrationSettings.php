<?php

namespace App\Services\Integrations;

use App\Models\Setting;

class IntegrationSettings
{
    public static function rssSources(): array
    {
        $sources = Setting::value('rss_sources', [
            'Pengumuman Badilum' => 'https://rss.pt-yogyakarta.go.id/?badilumpengumuman',
            'Pengumuman Mahkamah Agung RI' => 'https://rss.pt-yogyakarta.go.id/?maripengumuman',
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

    public static function youtubeApiKey(): string
    {
        return (string) Setting::value('youtube_api_key', '');
    }

    public static function sippScheduleUrl(): string
    {
        return (string) Setting::value(
            'sipp_schedule_url',
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang'
        );
    }

    public static function sippApiUrl(): string
    {
        return (string) Setting::value(
            'sipp_api_url',
            'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang'
        );
    }

    public static function sippApiKey(): string
    {
        return (string) Setting::value('sipp_api_key', '');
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
