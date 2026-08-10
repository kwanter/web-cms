<?php

namespace Tests\Feature\Updater;

use App\Services\Updater\ArtifactDownloader;
use App\Services\Updater\UpdaterException;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ArtifactDownloaderSecurityTest extends TestCase
{
    public function test_rejects_redirect_to_non_allowlisted_host(): void
    {
        Http::fake([
            'https://github.com/start' => Http::response('', 302, ['Location' => 'https://evil.example/artifact.tar']),
        ]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('non-allowlisted host');

        (new ArtifactDownloader)->download('https://github.com/start', 'a.tar');
    }

    public function test_does_not_escape_allowlist_across_redirect_hops(): void
    {
        Http::fake([
            'https://github.com/start' => Http::response('', 302, ['Location' => 'https://objects.githubusercontent.com/x']),
            'https://objects.githubusercontent.com/x' => Http::response('', 302, ['Location' => 'https://release-assets.githubusercontent.com/y']),
            'https://release-assets.githubusercontent.com/y' => Http::response('', 302, ['Location' => 'http://10.0.0.1/internal']),
        ]);

        $this->expectException(UpdaterException::class);

        (new ArtifactDownloader)->download('https://github.com/start', 'a.tar');
    }

    public function test_redirect_loop_is_bounded(): void
    {
        Http::fake(fn () => Http::response('', 302, ['Location' => 'https://github.com/loop']));

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Too many redirects');

        (new ArtifactDownloader)->download('https://github.com/start', 'a.tar');
    }

    public function test_rejects_path_traversal_in_asset_name(): void
    {
        Http::fake();

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Unsafe artifact name');

        (new ArtifactDownloader)->download('https://github.com/start', '../../public/index.php');
    }
}
