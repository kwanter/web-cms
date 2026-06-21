<?php

namespace App\Services\Updater;

use Illuminate\Support\Facades\Http;

class GitHubReleaseClient
{
    public function latest(): array
    {
        $repo = config('updater.github_repo');
        $response = Http::withHeaders($this->headers())->acceptJson()->get("https://api.github.com/repos/{$repo}/releases/latest");
        if (! $response->successful()) {
            throw new UpdaterException("GitHub release lookup failed: HTTP {$response->status()}");
        }

        return $this->normalizeRelease($response->json());
    }

    public function authHeaders(): array
    {
        return $this->headers();
    }

    public function needsAuthenticatedAsset(): bool
    {
        return (bool) config('updater.github_token');
    }

    protected function headers(): array
    {
        $headers = ['User-Agent' => 'web-cms-updater', 'Accept' => 'application/vnd.github+json'];
        if ($token = config('updater.github_token')) {
            $headers['Authorization'] = "Bearer {$token}";
        }

        return $headers;
    }

    protected function normalizeRelease(array $release): array
    {
        $assets = collect($release['assets'] ?? []);
        $artifact = $assets->first(fn ($a) => str_ends_with((string) $a['name'], '.tar.gz'));
        $checksum = $assets->first(fn ($a) => str_ends_with((string) $a['name'], '.sha256'));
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
            'manifest' => $manifest ? $this->normalizeAsset($manifest, $authenticated) : null,
        ];
    }

    protected function normalizeAsset(array $asset, bool $authenticated): array
    {
        return [
            'name' => $asset['name'],
            'url' => $authenticated ? ($asset['url'] ?? $asset['browser_download_url']) : ($asset['browser_download_url'] ?? $asset['url']),
            'accept' => $authenticated ? 'application/octet-stream' : null,
        ];
    }
}
