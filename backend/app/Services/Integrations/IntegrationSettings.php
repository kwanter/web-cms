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

    /**
     * Statistics snapshot endpoint of the SIPP web. Not derivable from the
     * schedule API path: deployments ship different controllers, so this is
     * its own setting. The default is the endpoint proven live for this
     * court (GET ?tahun=YYYY&bulan=MM).
     */
    public static function sippStatisticsUrl(): string
    {
        return (string) Setting::value(
            'sipp_statistics_url',
            'https://sipp.pn-tanahgrogot.go.id/api_statistik_perkara',
        );
    }

    public static function sippApiKey(): string
    {
        return (string) Setting::value('sipp_api_key', '');
    }

    /**
     * Whether THIS server should fetch the SIPP hearing schedule itself.
     * Turned off when the office-LAN push runner feeds production instead
     * (the hosting's outbound connection to SIPP is refused).
     */
    public static function scheduleSyncEnabled(): bool
    {
        return filter_var(Setting::value('sipp_schedule_sync_enabled', 'true'), FILTER_VALIDATE_BOOL);
    }

    /** Whether THIS server should fetch case statistics from SIPP itself. */
    public static function statisticsSyncEnabled(): bool
    {
        return filter_var(Setting::value('sipp_statistics_sync_enabled', 'true'), FILTER_VALIDATE_BOOL);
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
