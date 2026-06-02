<?php

namespace App\Services\Updater;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

class ArtifactDownloader
{
    public function download(string $url, string $name, array $headers = []): string
    {
        $dir = 'updates/downloads';
        Storage::disk('local')->makeDirectory($dir);
        $target = storage_path("app/{$dir}/{$name}");
        $tmp = $target.'.tmp';
        $request = Http::timeout((int) config('updater.download_timeout', 300));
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

    public function downloadText(string $url, array $headers = []): string
    {
        $request = Http::timeout(60);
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
}
