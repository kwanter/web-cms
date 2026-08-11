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

    public function test_fetch_options_pins_explicit_https_port(): void
    {
        // AUD-39: an explicit URL port must be the pinned port — pinning the
        // scheme default would never match the real connect (host:8443), so
        // curl would re-resolve DNS at connect time.
        $opts = SafeOutboundUrl::fetchOptions('https://1.1.1.1:8443/feed');

        $resolve = $opts['curl'][CURLOPT_RESOLVE];
        $this->assertContains('1.1.1.1:8443:1.1.1.1', $resolve);
        $this->assertNotContains('1.1.1.1:443:1.1.1.1', $resolve);
    }

    public function test_fetch_options_pins_explicit_http_port(): void
    {
        $opts = SafeOutboundUrl::fetchOptions('http://1.1.1.1:8080/feed');

        $resolve = $opts['curl'][CURLOPT_RESOLVE];
        $this->assertContains('1.1.1.1:8080:1.1.1.1', $resolve);
    }

    public function test_validate_fails_closed_when_dns_yields_no_addresses(): void
    {
        // AUD-39: a hostname that resolves to nothing must be rejected, not
        // passed through unpinned — an empty address list means no
        // private-range check ran and no CURLOPT_RESOLVE pin will be emitted.
        // RFC 2606 reserves .invalid: resolution is guaranteed to fail.
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://no-such-host.invalid/feed');
    }

    public function test_fetch_options_fails_closed_when_dns_yields_no_addresses(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::fetchOptions('http://no-such-host.invalid/feed');
    }

    public function test_fetch_options_rejects_private_host(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::fetchOptions('http://127.0.0.1/internal');
    }
}
