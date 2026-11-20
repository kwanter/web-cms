<?php

namespace Tests\Feature;

use App\Support\Content\IframeAllowlist;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PurifierIframeAllowlistTest extends TestCase
{
    use RefreshDatabase;

    public function test_evil_host_storage_iframe_is_stripped(): void
    {
        $cleaned = clean('<iframe src="https://evil.com/storage/x"></iframe>', 'post-content');

        $this->assertStringNotContainsString('iframe', $cleaned);
    }

    public function test_youtube_and_vimeo_embeds_survive(): void
    {
        $html = '<iframe src="https://www.youtube.com/embed/abc123"></iframe>'
            .'<iframe src="https://player.vimeo.com/video/456"></iframe>';

        $cleaned = clean($html, 'post-content');

        $this->assertStringContainsString('youtube.com/embed/abc123', $cleaned);
        $this->assertStringContainsString('player.vimeo.com/video/456', $cleaned);
    }

    public function test_tiptap_youtube_wrapper_survives_post_content_cleaning(): void
    {
        $html = '<div data-youtube-video=""><iframe src="https://www.youtube.com/embed/abc123" width="640" height="480"></iframe></div>';

        $cleaned = clean($html, 'post-content');

        $this->assertStringContainsString('data-youtube-video', $cleaned);
        $this->assertStringContainsString('youtube.com/embed/abc123', $cleaned);
    }

    public function test_protocol_relative_and_nowww_youtube_embeds_survive(): void
    {
        $html = '<iframe src="//youtube.com/embed/abc123"></iframe>'
            .'<iframe src="//www.youtube-nocookie.com/embed/def456"></iframe>'
            .'<iframe src="//youtube-nocookie.com/embed/jkl012"></iframe>'
            .'<iframe src="https://youtube.com/embed/ghi789"></iframe>';

        $cleaned = clean($html, 'post-content');

        $this->assertStringContainsString('youtube.com/embed/abc123', $cleaned);
        $this->assertStringContainsString('youtube-nocookie.com/embed/def456', $cleaned);
        $this->assertStringContainsString('youtube-nocookie.com/embed/jkl012', $cleaned);
        $this->assertStringContainsString('youtube.com/embed/ghi789', $cleaned);
    }

    public function test_self_hosted_storage_iframe_survives(): void
    {
        $host = (string) parse_url((string) config('app.url'), PHP_URL_HOST);
        $cleaned = clean("<iframe src=\"https://{$host}/storage/media/1/video.mp4\"></iframe>", 'post-content');

        $this->assertStringContainsString('iframe', $cleaned);
    }

    public function test_loopback_iframe_is_stripped_when_loopback_is_not_allowed(): void
    {
        config([
            'purifier.settings.post-content.URI.SafeIframeRegexp' => IframeAllowlist::regexp(
                allowLoopback: false,
                appUrl: (string) config('app.url'),
            ),
        ]);

        $cleaned = clean('<iframe src="http://127.0.0.1:8080/storage/x"></iframe>', 'post-content');

        $this->assertStringNotContainsString('iframe', $cleaned);
    }

    /**
     * B2: target=_blank must never survive without rel="noopener noreferrer".
     */
    public function test_target_blank_links_get_noopener_noreferrer(): void
    {
        $cleaned = clean('<p><a href="https://example.com" target="_blank">x</a></p>', 'post-content');

        $this->assertStringContainsString('noopener', $cleaned);
        $this->assertStringContainsString('noreferrer', $cleaned);
    }

    public function test_youtube_profile_target_blank_gets_noopener_noreferrer(): void
    {
        $cleaned = clean('<a href="https://example.com" target="_blank">x</a>', 'youtube');

        $this->assertStringContainsString('noopener', $cleaned);
        $this->assertStringContainsString('noreferrer', $cleaned);
    }
}
