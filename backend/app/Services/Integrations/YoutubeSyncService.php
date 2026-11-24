<?php

namespace App\Services\Integrations;

use App\Models\YoutubeItem;
use App\Services\Cache\PublicCacheInvalidator;
use App\Support\ExternalLink;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class YoutubeSyncService
{
    private IntegrationRunCoordinator $runs;

    public function __construct(?IntegrationRunCoordinator $runs = null)
    {
        $this->runs = $runs ?? new IntegrationRunCoordinator;
    }

    public function sync(?string $feedUrl = null): int
    {
        $feedUrl ??= IntegrationSettings::youtubeFeedUrl();
        $apiKey = IntegrationSettings::youtubeApiKey();

        $count = $this->runs->run('youtube', $feedUrl, function () use ($feedUrl, $apiKey): int {
            // The public RSS endpoint (youtube.com/feeds/videos.xml) has been
            // flapping global 404s since early 2026, so when a Data API key is
            // configured it is the primary source; the XML feed is the
            // fallback that keeps the sync working while no key is set.
            if ($apiKey !== '') {
                try {
                    return $this->syncViaApi($apiKey, $feedUrl);
                } catch (Throwable $apiError) {
                    Log::warning('YouTube Data API sync failed; falling back to the XML feed.', [
                        'error' => $apiError->getMessage(),
                    ]);
                }
            }

            return $this->syncFeed($feedUrl);
        });

        if ($count > 0) {
            app(PublicCacheInvalidator::class)->invalidate();
        }

        return $count;
    }

    /** Extract the UC… channel id from a videos.xml feed URL, if present. */
    public static function channelIdFromFeedUrl(string $feedUrl): ?string
    {
        if (preg_match('/[?&]channel_id=([A-Za-z0-9_-]+)/', $feedUrl, $matches) === 1
            && str_starts_with($matches[1], 'UC')) {
            return $matches[1];
        }

        return null;
    }

    /**
     * Primary source: YouTube Data API v3 playlistItems over the channel's
     * uploads playlist (channel id with the UC prefix swapped for UU).
     * Two quota units per sync (channels.list + playlistItems.list).
     */
    protected function syncViaApi(string $apiKey, string $feedUrl): int
    {
        $channelId = self::channelIdFromFeedUrl($feedUrl);

        if ($channelId === null) {
            throw new \RuntimeException("YouTube feed URL {$feedUrl} does not contain a channel_id; the Data API path needs one.");
        }

        $channelTitle = 'YouTube';
        $channelResponse = Http::timeout(20)
            ->withOptions(SafeOutboundUrl::fetchOptions('https://www.googleapis.com/youtube/v3/channels'))
            ->get('https://www.googleapis.com/youtube/v3/channels', [
                'part' => 'snippet',
                'id' => $channelId,
                'key' => $apiKey,
            ]);
        $channelResponse->throw();
        $channelTitle = trim((string) data_get($channelResponse->json(), 'items.0.snippet.title', 'YouTube')) ?: 'YouTube';

        $response = Http::timeout(20)
            ->withOptions(SafeOutboundUrl::fetchOptions('https://www.googleapis.com/youtube/v3/playlistItems'))
            ->get('https://www.googleapis.com/youtube/v3/playlistItems', [
                'part' => 'snippet',
                'playlistId' => 'UU'.substr($channelId, 2),
                'maxResults' => 50,
                'key' => $apiKey,
            ]);
        $response->throw();

        $count = 0;
        $syncedIds = [];

        foreach (data_get($response->json(), 'items', []) as $item) {
            $videoId = trim((string) data_get($item, 'snippet.resourceId.videoId', ''));

            if (! self::isSafeVideoId($videoId)) {
                continue;
            }

            $fallbackThumbnail = "https://i.ytimg.com/vi/{$videoId}/hqdefault.jpg";

            YoutubeItem::query()->updateOrCreate(
                ['video_id' => $videoId],
                [
                    'source_name' => $channelTitle,
                    'source_url' => $feedUrl,
                    'title' => trim((string) data_get($item, 'snippet.title', 'Untitled Video')),
                    'watch_url' => "https://www.youtube.com/watch?v={$videoId}",
                    'embed_url' => "https://www.youtube.com/embed/{$videoId}",
                    'thumbnail_url' => ExternalLink::normalizeHttpUrl(
                        data_get($item, 'snippet.thumbnails.medium.url'),
                        $fallbackThumbnail,
                    ),
                    'summary' => trim((string) data_get($item, 'snippet.description', '')),
                    'published_at' => $this->normalizeDate((string) data_get($item, 'snippet.publishedAt')),
                    'is_active' => true,
                ]
            );

            $syncedIds[] = $videoId;
            $count++;
        }

        $this->deactivateStaleItems($syncedIds);

        return $count;
    }

    protected function syncFeed(string $feedUrl): int
    {
        // AUD-16: SSRF guard + DNS pin + redirect rejection.
        $response = Http::timeout(20)
            ->withOptions(SafeOutboundUrl::fetchOptions((string) $feedUrl))
            ->withHeaders(['Accept' => 'application/xml, text/xml;q=0.9, */*;q=0.8'])
            ->get($feedUrl);

        if ($response->redirect()) {
            throw new \RuntimeException("YouTube feed {$feedUrl} returned a redirect; redirects are not allowed.");
        }

        $response->throw();
        $xml = simplexml_load_string($response->body(), options: LIBXML_NONET | LIBXML_NOCDATA);

        if (! $xml) {
            throw new \RuntimeException("Unable to parse YouTube feed XML from {$feedUrl}");
        }

        $namespaces = $xml->getNamespaces(true);
        $entries = $xml->entry ?? [];
        $channelTitle = trim((string) ($xml->title ?? 'YouTube'));
        $count = 0;
        $syncedIds = [];

        foreach ($entries as $entry) {
            $media = isset($namespaces['media']) ? $entry->children($namespaces['media']) : null;
            $yt = isset($namespaces['yt']) ? $entry->children($namespaces['yt']) : null;
            $videoId = trim((string) ($yt?->videoId ?? ''));

            if (! self::isSafeVideoId($videoId)) {
                continue;
            }

            $watchUrl = "https://www.youtube.com/watch?v={$videoId}";
            $fallbackThumbnail = "https://i.ytimg.com/vi/{$videoId}/hqdefault.jpg";

            $thumbnailAttr = $media?->group?->thumbnail?->attributes()?->url;

            YoutubeItem::query()->updateOrCreate(
                ['video_id' => $videoId],
                [
                    'source_name' => $channelTitle,
                    'source_url' => $feedUrl,
                    'title' => trim((string) ($entry->title ?? 'Untitled Video')),
                    'watch_url' => $watchUrl,
                    'embed_url' => "https://www.youtube.com/embed/{$videoId}",
                    'thumbnail_url' => ExternalLink::normalizeHttpUrl(
                        $thumbnailAttr !== null ? (string) $thumbnailAttr : null,
                        $fallbackThumbnail,
                    ),
                    'summary' => trim((string) ($media?->group?->description ?? $entry->children('http://www.w3.org/2005/Atom')->content ?? '')),
                    'published_at' => $this->normalizeDate((string) ($entry->published ?? null)),
                    'is_active' => true,
                ]
            );

            $syncedIds[] = $videoId;
            $count++;
        }

        // The homepage shows whatever is active in youtube_items, so videos the
        // current feed no longer lists (e.g. after the feed URL changes in
        // settings) must be deactivated — otherwise stale entries linger on
        // the homepage indefinitely.
        $this->deactivateStaleItems($syncedIds);

        return $count;
    }

    private static function isSafeVideoId(string $videoId): bool
    {
        return preg_match('/^[A-Za-z0-9_-]{1,64}$/', $videoId) === 1;
    }

    /** @param list<string> $syncedIds */
    protected function deactivateStaleItems(array $syncedIds): void
    {
        $stale = YoutubeItem::query()->where('is_active', true);
        if ($syncedIds !== []) {
            $stale->whereNotIn('video_id', $syncedIds);
        }
        $stale->update(['is_active' => false]);
    }

    protected function normalizeDate(?string $value): ?string
    {
        if (blank($value)) {
            return null;
        }

        try {
            return Carbon::parse($value)->toDateTimeString();
        } catch (Throwable) {
            return null;
        }
    }
}
