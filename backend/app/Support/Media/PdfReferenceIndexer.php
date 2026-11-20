<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\Post;
use App\Models\PostPdfReference;
use DOMDocument;
use Illuminate\Support\Facades\DB;

/**
 * Extracts the /storage-relative attachment paths a post body references.
 *
 * Only anchors count: the public PDF route serves attachment links, so images
 * and other media must not widen access. Rules mirror the historical
 * `PdfPublicationAccess::contentReferencesPath` check exactly: no query string,
 * no credentials, no traversal, and an absolute URL must match the configured
 * public disk origin.
 */
final class PdfReferenceIndexer
{
    /**
     * @return list<string>
     */
    public static function pathsFor(?string $html): array
    {
        if ($html === null || trim($html) === '') {
            return [];
        }

        $document = new DOMDocument;
        if (! $document->loadHTML('<?xml encoding="utf-8"?>'.$html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING)) {
            return [];
        }

        $storageUrl = parse_url((string) config('filesystems.disks.public.url'));
        $paths = [];

        foreach ($document->getElementsByTagName('a') as $anchor) {
            $relative = self::relativePath($anchor->getAttribute('href'), $storageUrl);
            if ($relative !== null) {
                $paths[$relative] = true;
            }
        }

        return array_keys($paths);
    }

    /**
     * Rebuild the index for every post, replacing each post's rows atomically.
     *
     * Used by the artisan command and by the deploy-time data migration, so a
     * cPanel host with no terminal still gets a correct index when migrations
     * run through the browser bootstrap runner.
     *
     * @return int number of posts processed
     */
    public static function rebuildAll(int $chunkSize = 200): int
    {
        $indexed = 0;

        Post::query()
            ->select(['id', 'content'])
            ->chunkById($chunkSize, function ($posts) use (&$indexed): void {
                foreach ($posts as $post) {
                    DB::transaction(function () use ($post): void {
                        PostPdfReference::query()->where('post_id', $post->id)->delete();

                        foreach (self::pathsFor($post->content) as $path) {
                            PostPdfReference::query()->create([
                                'post_id' => $post->id,
                                'path' => $path,
                            ]);
                        }
                    });

                    $indexed++;
                }
            });

        return $indexed;
    }

    /**
     * @param  array<string, int|string>|false  $storageUrl
     */
    private static function relativePath(string $href, array|false $storageUrl): ?string
    {
        $url = parse_url($href);
        if ($url === false || isset($url['query'])) {
            return null;
        }

        $path = $url['path'] ?? '';
        if (! str_starts_with($path, '/storage/')) {
            return null;
        }

        $relative = substr($path, strlen('/storage/'));
        if ($relative === '' || str_contains($relative, '..')) {
            return null;
        }

        if (isset($url['user']) || isset($url['pass'])) {
            return null;
        }

        if (isset($url['host'], $url['scheme'])) {
            if ($storageUrl === false) {
                return null;
            }

            $sameOrigin = strtolower((string) $url['scheme']) === strtolower((string) ($storageUrl['scheme'] ?? ''))
                && strtolower((string) $url['host']) === strtolower((string) ($storageUrl['host'] ?? ''))
                && ($url['port'] ?? null) === ($storageUrl['port'] ?? null);

            return $sameOrigin ? $relative : null;
        }

        // Relative hrefs must be root-relative, never protocol-relative.
        if (! str_starts_with($href, '/') || str_starts_with($href, '//')) {
            return null;
        }

        return $relative;
    }
}
