<?php

namespace App\Services\Updater;

use Illuminate\Support\Facades\Http;

class SmokeTester
{
    public function run(): void
    {
        $base = rtrim((string) config('updater.smoke_base_url'), '/');
        foreach ((array) config('updater.smoke_paths', []) as $path) {
            $url = $base.'/'.ltrim((string) $path, '/');
            $response = Http::timeout(15)->get($url);
            if ($response->status() >= 500 || $response->status() === 0) {
                throw new UpdaterException("Smoke check failed: {$url} HTTP {$response->status()}");
            }
        }
    }
}
