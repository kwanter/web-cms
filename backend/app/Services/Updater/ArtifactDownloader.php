<?php

namespace App\Services\Updater;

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
    ];

    /**
     * @param  array<string, string|null>  $headers
     */
    public function download(string $url, string $name, array $headers = []): string
    {
        $this->assertAllowedUrl($url);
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
        $response = $request->sink($tmp)->get($url);
        if (! $response->successful()) {
            @unlink($tmp);
            throw new UpdaterException("Download failed: HTTP {$response->status()}");
        }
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
        $response = $request->get($url);
        if (! $response->successful()) {
            throw new UpdaterException("Download failed: HTTP {$response->status()}");
        }

        return $response->body();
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
