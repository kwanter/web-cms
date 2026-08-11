<?php

namespace App\Services\Updater;

use Illuminate\Support\Facades\Http;

class GitHubReleaseClient
{
    /**
     * @return array<string, mixed>
     */
    public function latest(): array
    {
        $repo = config('updater.github_repo');
        $response = Http::withHeaders($this->headers())->acceptJson()->get("https://api.github.com/repos/{$repo}/releases/latest");
        if (! $response->successful()) {
            throw new UpdaterException("GitHub release lookup failed: HTTP {$response->status()}");
        }

        return $this->normalizeRelease($response->json());
    }

    /**
     * @return array<string, string>
     */
    public function authHeaders(): array
    {
        return $this->headers();
    }

    public function needsAuthenticatedAsset(): bool
    {
        return (bool) config('updater.github_token');
    }

    /**
     * @return array<string, string>
     */
    protected function headers(): array
    {
        $headers = ['User-Agent' => 'web-cms-updater', 'Accept' => 'application/vnd.github+json'];
        if ($token = config('updater.github_token')) {
            $headers['Authorization'] = "Bearer {$token}";
        }

        return $headers;
    }

    /**
     * @param  array<string, mixed>  $release
     * @return array<string, mixed>
     */
    protected function normalizeRelease(array $release): array
    {
        /** @var array<int, array<string, mixed>> $assetsList */
        $assetsList = is_array($release['assets'] ?? null) ? $release['assets'] : [];
        $assets = collect($assetsList);
        $artifact = $assets->first(fn ($a) => str_ends_with((string) $a['name'], '.tar.gz'));
        $checksum = $assets->first(fn ($a) => str_ends_with((string) $a['name'], '.sha256'));
        $signature = $assets->first(fn ($a) => str_ends_with((string) $a['name'], '.sig'));
        $manifest = $assets->first(fn ($a) => $a['name'] === 'manifest.json');
        if (! $artifact || ! $checksum) {
            throw new UpdaterException('Release missing .tar.gz or .sha256 asset.');
        }

        $authenticated = $this->needsAuthenticatedAsset();

        return [
            'version' => ltrim((string) ($release['tag_name'] ?? ''), 'v'),
            'tag_name' => $release['tag_name'] ?? null,
            'release_url' => $release['html_url'] ?? null,
            'published_at' => $release['published_at'] ?? null,
            'body' => trim((string) ($release['body'] ?? '')) ?: null,
            'artifact' => $this->normalizeAsset($artifact, $authenticated),
            'checksum' => $this->normalizeAsset($checksum, $authenticated),
            'signature' => $signature ? $this->normalizeAsset($signature, $authenticated) : null,
            'manifest' => $manifest ? $this->normalizeAsset($manifest, $authenticated) : null,
        ];
    }

    /**
     * @param  array<string, mixed>  $asset
     * @return array<string, mixed>
     */
    protected function normalizeAsset(array $asset, bool $authenticated): array
    {
        return [
            'name' => $asset['name'],
            'url' => $authenticated ? ($asset['url'] ?? $asset['browser_download_url']) : ($asset['browser_download_url'] ?? $asset['url']),
            'accept' => $authenticated ? 'application/octet-stream' : null,
        ];
    }
}
