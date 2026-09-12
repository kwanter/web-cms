<?php

namespace App\Services\Integrations;

use App\Models\YoutubeItem;
use App\Services\Cache\PublicCacheInvalidator;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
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

        $count = $this->runs->run('youtube', $feedUrl, fn (): int => $this->syncFeed($feedUrl));

        if ($count > 0) {
            app(PublicCacheInvalidator::class)->invalidate();
        }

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

            if ($videoId === '') {
                continue;
            }

            $watchUrl = "https://www.youtube.com/watch?v={$videoId}";

            YoutubeItem::query()->updateOrCreate(
                ['video_id' => $videoId],
                [
                    'source_name' => $channelTitle,
                    'source_url' => $feedUrl,
                    'title' => trim((string) ($entry->title ?? 'Untitled Video')),
                    'watch_url' => $watchUrl,
                    'embed_url' => "https://www.youtube.com/embed/{$videoId}",
                    'thumbnail_url' => trim((string) ($media?->group?->thumbnail?->attributes()->url ?? "https://i.ytimg.com/vi/{$videoId}/hqdefault.jpg")),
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
        $stale = YoutubeItem::query()->where('is_active', true);
        if ($syncedIds !== []) {
            $stale->whereNotIn('video_id', $syncedIds);
        }
        $stale->update(['is_active' => false]);

        return $count;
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
