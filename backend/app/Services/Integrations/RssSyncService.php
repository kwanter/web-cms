<?php

namespace App\Services\Integrations;

use App\Models\IntegrationRun;
use App\Models\RssItem;
use App\Services\Cache\PublicCacheInvalidator;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class RssSyncService
{
    public function sync(?array $sources = null): int
    {
        $sources ??= IntegrationSettings::rssSources();

        $synced = 0;

        foreach ($sources as $label => $url) {
            $run = IntegrationRun::query()->create([
                'integration_name' => 'rss',
                'source' => $url,
                'status' => 'running',
                'started_at' => now(),
            ]);

            try {
                // SSRF guard: reject private/internal/reserved hosts and pin
                // DNS to prevent rebinding between validate and fetch.
                $response = Http::timeout(20)
                    ->withOptions(SafeOutboundUrl::fetchOptions((string) $url))
                    ->withHeaders(['Accept' => 'application/xml, text/xml;q=0.9, */*;q=0.8'])
                    ->get($url);

                if ($response->redirect()) {
                    throw new \RuntimeException("RSS source {$url} returned a redirect; redirects are not allowed.");
                }

                $response->throw();
                $xml = simplexml_load_string($response->body(), options: LIBXML_NONET | LIBXML_NOCDATA);

                if (! $xml) {
                    throw new \RuntimeException("Unable to parse RSS XML from {$url}");
                }

                $items = $xml->channel?->item ?? [];
                $count = 0;

                foreach ($items as $item) {
                    $guid = trim((string) ($item->guid ?? $item->link ?? Str::uuid()->toString()));
                    $title = trim((string) ($item->title ?? 'Untitled RSS Item'));

                    RssItem::query()->updateOrCreate(
                        ['guid' => $guid],
                        [
                            'source_name' => (string) $label,
                            'source_url' => (string) $url,
                            'title' => $title,
                            'link_url' => trim((string) ($item->link ?? $url)),
                            'summary' => trim((string) ($item->description ?? '')),
                            'published_at' => $this->normalizeDate((string) ($item->pubDate ?? null)),
                            'is_active' => true,
                        ]
                    );

                    $count++;
                }

                $run->update([
                    'status' => 'success',
                    'items_synced' => $count,
                    'finished_at' => now(),
                ]);

                $synced += $count;
            } catch (Throwable $exception) {
                $run->update([
                    'status' => 'failed',
                    'error_message' => $exception->getMessage(),
                    'finished_at' => now(),
                ]);

                throw $exception;
            }
        }

        if ($synced > 0) {
            app(PublicCacheInvalidator::class)->invalidate();
        }

        return $synced;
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
