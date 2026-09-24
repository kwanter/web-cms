<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\Post;
use DOMDocument;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;

final class PdfPublicationAccess
{
    public function allows(string $path): bool
    {
        // pdf.js issues several range requests per render, so keep this scan
        // cheap: the raw substring check skips the DOMDocument parse for every
        // post whose content cannot possibly reference the path. Semantics are
        // identical to contentReferencesPath (exact /storage/{path} anchors),
        // and results are never cached so revocation stays immediate.
        $needle = '/storage/'.$path;

        foreach (Post::published()->whereNotNull('content')->cursor() as $post) {
            $content = (string) $post->content;

            if (! str_contains($content, $needle)) {
                continue;
            }

            if ($this->contentReferencesPath($content, $path)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array{kind: string, id: string, expires: string, signature: string}  $proof
     */
    public function allowsPreview(string $path, array $proof): bool
    {
        $kind = $proof['kind'];
        $id = $proof['id'];
        $expires = $proof['expires'];
        $signature = $proof['signature'];

        if (! in_array($kind, ['posts', 'pages'], true)
            || ! preg_match('/\\A[1-9][0-9]*\\z/', $id)
            || ! preg_match('/\\A[1-9][0-9]*\\z/', $expires)
            || ! preg_match('/\\A[a-f0-9]{64}\\z/', $signature)) {
            return false;
        }

        $idValue = (int) $id;
        $expiresAt = (int) $expires;
        $now = now()->timestamp;
        if ((string) $idValue !== $id
            || (string) $expiresAt !== $expires
            || $expiresAt < $now
            || $expiresAt > $now + 900) {
            return false;
        }

        $route = 'api.v1.public.previews.'.$kind;
        $canonicalUrl = URL::route($route, ['post' => $idValue]);
        $query = http_build_query([
            'expires' => $expires,
            'signature' => $signature,
        ], '', '&', PHP_QUERY_RFC3986);
        $signedRequest = Request::create($canonicalUrl.'?'.$query);

        if (! URL::hasValidSignature($signedRequest)) {
            return false;
        }

        $postType = $kind === 'posts' ? 'post' : 'page';
        $post = Post::query()
            ->whereKey($idValue)
            ->where('post_type', $postType)
            ->whereNotNull('content')
            ->first();

        return $post !== null && $this->contentReferencesPath((string) $post->content, $path);
    }

    public function contentReferencesPath(string $content, string $path): bool
    {
        $expected = '/storage/'.$path;
        $storageUrl = parse_url((string) config('filesystems.disks.public.url'));
        $document = new DOMDocument;

        if (! $document->loadHTML('<?xml encoding="utf-8"?>'.$content, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING)) {
            return false;
        }

        foreach ($document->getElementsByTagName('a') as $anchor) {
            $href = $anchor->getAttribute('href');
            $url = parse_url($href);
            if ($url === false || isset($url['query']) || ($url['path'] ?? null) !== $expected) {
                continue;
            }

            if (! isset($url['host']) && ! isset($url['scheme'])) {
                if (str_starts_with($href, '/') && ! str_starts_with($href, '//')) {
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

        return false;
    }
}
