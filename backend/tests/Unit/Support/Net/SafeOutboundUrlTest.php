<?php

namespace Tests\Unit\Support\Net;

use App\Support\Net\SafeOutboundUrl;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class SafeOutboundUrlTest extends TestCase
{
    public function test_rejects_ipv6_loopback_literal(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://[::1]/internal');
    }

    public function test_rejects_ipv6_ula_literal(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://[fd00::1]/internal');
    }

    public function test_rejects_ipv4_mapped_ipv6_loopback(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://[::ffff:127.0.0.1]/internal');
    }

    public function test_accepts_public_ipv6_literal(): void
    {
        $result = SafeOutboundUrl::validate('http://[2606:4700:4700::1111]/feed');

        $this->assertSame('2606:4700:4700::1111', $result['host']);
        $this->assertContains('2606:4700:4700::1111', $result['addresses']);
    }

    public function test_rejects_numeric_encoded_loopback(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://2130706433/internal');
    }

    public function test_rejects_hex_encoded_loopback(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://0x7f000001/internal');
    }

    public function test_fetch_options_returns_resolve_pin_for_public_literal_ip(): void
    {
        // AUD-39: fetchOptions must pin DNS via CURLOPT_RESOLVE so cURL
        // cannot re-resolve to a different (private) address between
        // validation and fetch. Using a literal public IP guarantees the
        // test is deterministic regardless of DNS availability.
        $opts = SafeOutboundUrl::fetchOptions('https://1.1.1.1/feed');

        $this->assertFalse($opts['allow_redirects']);
        $this->assertArrayHasKey('curl', $opts);

        $resolve = $opts['curl'][CURLOPT_RESOLVE] ?? null;
        $this->assertNotNull($resolve);
        $this->assertNotEmpty($resolve);
        $this->assertContains('1.1.1.1:443:1.1.1.1', $resolve);
    }

    public function test_fetch_options_uses_http_port_for_http_url(): void
    {
        $opts = SafeOutboundUrl::fetchOptions('http://1.1.1.1/feed');

        $resolve = $opts['curl'][CURLOPT_RESOLVE];
        $this->assertContains('1.1.1.1:80:1.1.1.1', $resolve);
    }

    public function test_fetch_options_rejects_private_host(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::fetchOptions('http://127.0.0.1/internal');
    }
}
