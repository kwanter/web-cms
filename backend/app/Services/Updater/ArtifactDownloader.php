<?php

namespace App\Services\Updater;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

class ArtifactDownloader
{
    public function download(string $url, string $name): string
    {
        $dir = 'updates/downloads';
        Storage::disk('local')->makeDirectory($dir);
        $target = storage_path("app/{$dir}/{$name}");
        $tmp = $target.'.tmp';
        $response = Http::timeout((int) config('updater.download_timeout', 300))->sink($tmp)->get($url);
        if (! $response->successful()) {
            @unlink($tmp);
            throw new UpdaterException("Download failed: HTTP {$response->status()}");
        }
        rename($tmp, $target);

        return $target;
    }

    public function downloadText(string $url): string
    {
        $response = Http::timeout(60)->get($url);
        if (! $response->successful()) {
            throw new UpdaterException("Download failed: HTTP {$response->status()}");
        }

        return $response->body();
    }
}
