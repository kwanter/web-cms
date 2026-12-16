<?php

namespace App\Services\Integrations;

use App\Models\RssItem;
use App\Services\Cache\PublicCacheInvalidator;
use App\Support\ExternalLink;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Throwable;

class RssSyncService
{
    private IntegrationRunCoordinator $runs;

    public function __construct(?IntegrationRunCoordinator $runs = null)
    {
        $this->runs = $runs ?? new IntegrationRunCoordinator;
    }

    public function sync(?array $sources = null): int
    {
        $sources ??= IntegrationSettings::rssSources();

        $synced = 0;
        $firstFailure = null;

        foreach ($sources as $label => $url) {
            try {
                $synced += $this->runs->run('rss', (string) $url, fn (): int => $this->syncSource((string) $label, $url));
            } catch (Throwable $exception) {
                // The coordinator records each failure. Notify the caller after all feeds run.
                $firstFailure ??= $exception;
            }
        }

        if ($synced > 0) {
            app(PublicCacheInvalidator::class)->invalidate();
        }

        if ($firstFailure !== null) {
            throw $firstFailure;
        }

        return $synced;
    }

    protected function syncSource(string $label, string $url): int
    {
        // SSRF guard: reject private/internal/reserved hosts and pin
        // DNS to prevent rebinding between validate and fetch.
        $response = Http::timeout(20)
            ->withOptions(SafeOutboundUrl::fetchOptions($url, dnsFallback: config('services.rss.dns_fallback', [])))
            ->withHeaders(['Accept' => 'application/xml, text/xml;q=0.9, */*;q=0.8'])
            ->get($url);

        if ($response->redirect()) {
            throw new \RuntimeException("RSS source {$url} returned a redirect; redirects are not allowed.");
        }

        $response->throw();
        if (str_contains(strtolower($response->header('Content-Type')), 'json')) {
            return $this->syncWordPressItems($label, $url, $response->json());
        }
        $xml = simplexml_load_string($response->body(), options: LIBXML_NONET | LIBXML_NOCDATA);

        if (! $xml) {
            throw new \RuntimeException("Unable to parse RSS XML from {$url}");
        }

        $items = $xml->channel?->item ?? [];
        $count = 0;

        foreach ($items as $item) {
            $rawGuid = trim((string) ($item->guid ?? ''));
            if ($rawGuid === '') {
                $rawGuid = trim((string) ($item->link ?? ''));
            }
            if ($rawGuid === '') {
                $rawGuid = hash('sha256', trim((string) ($item->title ?? '')).'|'.trim((string) ($item->pubDate ?? '')).'|'.trim((string) ($item->description ?? '')));
            }
            $guid = 'rss:'.hash('sha256', $url).':'.sha1($rawGuid);
            $title = trim((string) ($item->title ?? 'Untitled RSS Item'));

            RssItem::query()->updateOrCreate(
                ['guid' => $guid],
                [
                    'source_name' => (string) $label,
                    'source_url' => (string) $url,
                    'title' => $title,
                    // Feed-supplied links are attacker-influenced (S1): keep
                    // only absolute http(s) URLs, falling back to the
                    // configured feed URL (already validated via
                    // SafeOutboundUrl). Stored summaries are stripped to
                    // plain text.
                    'link_url' => ExternalLink::normalizeHttpUrl($item->link ?? null, $url),
                    'summary' => strip_tags(trim((string) ($item->description ?? ''))),
                    'published_at' => $this->normalizeDate((string) ($item->pubDate ?? null)),
                    'is_active' => true,
                ]
            );

            $count++;
        }

        return $count;
    }

    private function syncWordPressItems(string $label, string $url, mixed $posts): int
    {
        if (! is_array($posts) || ! array_is_list($posts)) {
            throw new \RuntimeException('Expected a WordPress posts list.');
        }

        $rows = [];
        foreach ($posts as $post) {
            if (! is_array($post) || ! is_int($post['id'] ?? null) || $post['id'] <= 0
                || ! is_string($post['title']['rendered'] ?? null)
                || ! is_string($post['link'] ?? null)) {
                throw new \RuntimeException('Invalid WordPress post in feed response.');
            }
            $title = trim(strip_tags(html_entity_decode($post['title']['rendered'], ENT_QUOTES | ENT_HTML5, 'UTF-8')));
            if ($title === '') {
                throw new \RuntimeException('Empty WordPress post title.');
            }
            $excerpt = $post['excerpt']['rendered'] ?? '';
            if (! is_string($excerpt)) {
                throw new \RuntimeException('Invalid WordPress post excerpt.');
            }
            $date = $post['date_gmt'] ?? $post['date'] ?? null;
            if ($date !== null && ! is_string($date)) {
                throw new \RuntimeException('Invalid WordPress post date.');
            }
            $rows[] = [
                'guid' => 'wp:'.hash('sha256', $url).':'.$post['id'],
                'source_name' => $label,
                'source_url' => $url,
                'title' => $title,
                'link_url' => ExternalLink::normalizeHttpUrl($post['link'], $url),
                'summary' => trim(strip_tags(html_entity_decode($excerpt, ENT_QUOTES | ENT_HTML5, 'UTF-8'))),
                'published_at' => $this->normalizeDate($date !== null && isset($post['date_gmt']) ? $date.'Z' : $date),
                'is_active' => true,
            ];
        }

        DB::transaction(function () use ($rows): void {
            foreach ($rows as $row) {
                RssItem::query()->updateOrCreate(['guid' => $row['guid']], $row);
            }
        });

        return count($rows);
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
