<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\Post;
use App\Models\PostPdfReference;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;

final class PdfPublicationAccess
{
    public function allows(string $path): bool
    {
        return PostPdfReference::query()
            ->where('path', $path)
            ->whereIn('post_id', Post::query()->published()->select('id'))
            ->exists();
    }

    /**
     * Edit-time check against the supplied body. The admin resolve endpoint
     * gets the post directly, so it can reuse the same anchor rules without
     * trusting the index (which only exists for saved posts).
     */
    public function contentReferencesPath(string $content, string $path): bool
    {
        return in_array($path, PdfReferenceIndexer::pathsFor($content), true);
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
            ->first();

        return $post !== null
            && PostPdfReference::query()
                ->where('post_id', $post->id)
                ->where('path', $path)
                ->exists();
    }
}
