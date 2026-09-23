<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\Post;
use DOMDocument;

final class PdfPublicationAccess
{
    public function allows(string $path): bool
    {
        $expected = '/storage/'.$path;
        $storageUrl = parse_url((string) config('filesystems.disks.public.url'));

        foreach (Post::published()->whereNotNull('content')->cursor() as $post) {
            $document = new DOMDocument;
            if (! $document->loadHTML('<?xml encoding="utf-8"?>'.(string) $post->content, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING)) {
                continue;
            }

            foreach ($document->getElementsByTagName('a') as $anchor) {
                $url = parse_url($anchor->getAttribute('href'));
                if ($url === false || isset($url['query']) || ($url['path'] ?? null) !== $expected) {
                    continue;
                }

                if (! isset($url['host']) && ! isset($url['scheme'])) {
                    if (str_starts_with($anchor->getAttribute('href'), '/')
                        && ! str_starts_with($anchor->getAttribute('href'), '//')) {
                        return true;
                    }

                    continue;
                }

                if (isset($url['user']) || isset($url['pass'])) {
                    continue;
                }

                if (isset($url['host'], $url['scheme'])
                    && $storageUrl !== false
                    && strtolower($url['scheme']) === strtolower($storageUrl['scheme'] ?? '')
                    && strtolower($url['host']) === strtolower($storageUrl['host'] ?? '')
                    && ($url['port'] ?? null) === ($storageUrl['port'] ?? null)) {
                    return true;
                }
            }
        }

        return false;
    }
}
