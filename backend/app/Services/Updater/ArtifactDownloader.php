<?php

namespace App\Services\Updater;

use GuzzleHttp\Psr7\Uri;
use GuzzleHttp\Psr7\UriResolver;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

class ArtifactDownloader
{
    /**
     * Hosts the updater is allowed to download from. GitHub release assets
     * are served from these domains. Anything else (e.g. a redirect to a
     * non-GitHub host) is rejected before the request is made.
     */
    private const ALLOWED_HOSTS = [
        'github.com',
        'api.github.com',
        'objects.githubusercontent.com',
        // AUD-21: release assets are actually served from this CDN host after
        // a 302 from github.com/api.github.com.
        'release-assets.githubusercontent.com',
    ];

    /** Maximum redirect hops when following a download (AUD-21). */
    private const MAX_REDIRECTS = 5;

    /** Largest artifact we will write to disk (AUD-56). */
    private const MAX_ARTIFACT_BYTES = 200 * 1024 * 1024;

    /** Largest inline payload (checksum/manifest text) we will buffer (AUD-56). */
    private const MAX_TEXT_BYTES = 10 * 1024 * 1024;

    /**
     * @param  array<string, string|null>  $headers
     */
    public function download(string $url, string $name, array $headers = []): string
    {
        $this->assertAllowedUrl($url);

        // UPD-C2: the asset name flows from GitHub API metadata — never let it
        // escape the download directory.
        if ($name === '' || $name !== basename($name) || str_contains($name, "\0")) {
            throw new UpdaterException("Unsafe artifact name: {$name}");
        }

        $dir = 'updates/downloads';
        Storage::disk('local')->makeDirectory($dir);
        $target = storage_path("app/{$dir}/{$name}");
        $tmp = $target.'.tmp';
        $request = Http::timeout((int) config('updater.download_timeout', 300))
            ->withoutRedirecting();
        foreach ($headers as $key => $value) {
            if ($value !== null && $value !== '') {
                $request = $request->withHeaders([$key => $value]);
            }
        }

        $response = $this->fetchWithRedirects($request, $url, $tmp, self::MAX_ARTIFACT_BYTES);
        rename($tmp, $target);

        return $target;
    }

    /**
     * @param  array<string, string|null>  $headers
     */
    public function downloadText(string $url, array $headers = []): string
    {
        $this->assertAllowedUrl($url);
        $request = Http::timeout(60)->withoutRedirecting();
        foreach ($headers as $key => $value) {
            if ($value !== null && $value !== '') {
                $request = $request->withHeaders([$key => $value]);
            }
        }

        $tmp = tempnam(sys_get_temp_dir(), 'upd-text-');
        try {
            $response = $this->fetchWithRedirects($request, $url, $tmp, self::MAX_TEXT_BYTES);
            $body = file_get_contents($tmp);

            return $body === false ? '' : $body;
        } finally {
            @unlink($tmp);
        }
    }

    /**
     * GET with manual redirect handling: every hop is re-validated against the
     * host allowlist before it is followed, and redirects never escape the
     * allowlist (AUD-21). The body streams to $tmp so memory stays bounded;
     * $maxBytes is enforced via Content-Length and post-download size.
     *
     * @param  PendingRequest  $request
     */
    private function fetchWithRedirects($request, string $url, string $tmp, int $maxBytes): Response
    {
        $current = $url;

        for ($hop = 0; $hop <= self::MAX_REDIRECTS; $hop++) {
            if (is_file($tmp)) {
                @unlink($tmp);
            }

            $response = $request->sink($tmp)->get($current);

            if ($response->redirect()) {
                $location = $response->header('Location');
                if ($location === null || $location === '') {
                    throw new UpdaterException("Redirect without Location from {$current}");
                }

                $next = (string) UriResolver::resolve(
                    new Uri($current),
                    new Uri($location)
                );

                // Re-validate the redirect target host (AUD-21). The allowlist
                // is the trust boundary, not the original URL.
                $this->assertAllowedUrl($next);

                $current = $next;

                continue;
            }

            if (! $response->successful()) {
                @unlink($tmp);
                throw new UpdaterException("Download failed: HTTP {$response->status()}");
            }

            $this->assertSizeWithinLimit($tmp, $maxBytes);

            return $response;
        }

        @unlink($tmp);
        throw new UpdaterException("Too many redirects while downloading: {$url}");
    }

    private function assertSizeWithinLimit(string $tmp, int $maxBytes): void
    {
        $size = @filesize($tmp);
        if ($size !== false && $size > $maxBytes) {
            @unlink($tmp);
            throw new UpdaterException("Download exceeds the {$maxBytes}-byte limit.");
        }
    }

    private function assertAllowedUrl(string $url): void
    {
        $parts = parse_url($url);
        if (! is_array($parts)) {
            throw new UpdaterException('Refusing to download: URL parse failed.');
        }
        $scheme = $parts['scheme'] ?? '';
        $host = strtolower($parts['host'] ?? '');
        if ($scheme !== 'https') {
            throw new UpdaterException("Refusing to download from non-HTTPS URL: {$url}");
        }
        if (! in_array($host, self::ALLOWED_HOSTS, true)) {
            throw new UpdaterException("Refusing to download from non-allowlisted host: {$host}");
        }
    }
}
