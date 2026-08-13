<?php

namespace Tests\Feature\Support;

use App\Services\Integrations\YoutubeSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

class YoutubeSyncServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_rejects_private_host_before_any_request(): void
    {
        Http::fake();

        $this->expectException(InvalidArgumentException::class);

        (new YoutubeSyncService)->sync('http://192.168.1.5/feed');

        Http::assertNothingSent();
    }

    public function test_rejects_loopback_host_before_any_request(): void
    {
        Http::fake();

        $this->expectException(InvalidArgumentException::class);

        (new YoutubeSyncService)->sync('http://127.0.0.1:8000/feed');

        Http::assertNothingSent();
    }

    public function test_does_not_follow_redirects(): void
    {
        Http::fake([
            'https://1.1.1.1/feed' => Http::response('', 302, ['Location' => 'http://10.0.0.1/internal']),
        ]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('redirects are not allowed');

        (new YoutubeSyncService)->sync('https://1.1.1.1/feed');
    }

    public function test_syncs_valid_public_feed(): void
    {
        Http::fake([
            'https://1.1.1.1/feeds/videos.xml?channel_id=UC123' => Http::response(
                '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:yt="http://1.1.1.1/xml/schemas/2015"><entry><yt:videoId>abc123</yt:videoId><title>Video</title></entry></feed>',
                200,
                ['Content-Type' => 'application/xml']
            ),
        ]);

        $count = (new YoutubeSyncService)->sync('https://1.1.1.1/feeds/videos.xml?channel_id=UC123');

        $this->assertSame(1, $count);
        $this->assertDatabaseHas('youtube_items', ['video_id' => 'abc123']);
        $this->assertDatabaseHas('integration_runs', [
            'integration_name' => 'youtube',
            'status' => 'success',
        ]);

        Http::assertSent(fn (Request $request) => $request->url() === 'https://1.1.1.1/feeds/videos.xml?channel_id=UC123');
    }
}
