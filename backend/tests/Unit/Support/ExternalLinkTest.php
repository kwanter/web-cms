<?php

namespace Tests\Unit\Support;

use App\Support\ExternalLink;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

final class ExternalLinkTest extends TestCase
{
    public static function urlProvider(): array
    {
        return [
            'javascript scheme falls back' => ['javascript:alert(1)', 'https://feed.example', 'https://feed.example'],
            'data scheme falls back' => ['data:text/html,<b>x</b>', 'https://feed.example', 'https://feed.example'],
            'protocol-relative hostless falls back' => ['//hostless', 'https://feed.example', 'https://feed.example'],
            'relative path falls back' => ['/relative', 'https://feed.example', 'https://feed.example'],
            'empty falls back' => ['', 'https://feed.example', 'https://feed.example'],
            'whitespace-only falls back' => ['   ', 'https://feed.example', 'https://feed.example'],
            'https kept' => ['https://ok.example/a?b=1', 'https://feed.example', 'https://ok.example/a?b=1'],
            'http kept' => ['http://ok.example/a', 'https://feed.example', 'http://ok.example/a'],
            'uppercase scheme kept' => ['HTTPS://ok.example/a', 'https://feed.example', 'HTTPS://ok.example/a'],
            'null input falls back' => [null, 'https://feed.example', 'https://feed.example'],
        ];
    }

    #[DataProvider('urlProvider')]
    public function test_normalize_http_url(?string $raw, string $fallback, ?string $expected): void
    {
        $this->assertSame($expected, ExternalLink::normalizeHttpUrl($raw, $fallback));
    }

    public function test_normalize_http_url_returns_null_fallback_when_none_given(): void
    {
        $this->assertNull(ExternalLink::normalizeHttpUrl('javascript:alert(1)'));
        $this->assertNull(ExternalLink::normalizeHttpUrl(null));
        $this->assertSame('https://ok.example', ExternalLink::normalizeHttpUrl('https://ok.example'));
    }
}
