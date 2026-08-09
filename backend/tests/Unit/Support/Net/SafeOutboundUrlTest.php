<?php

declare(strict_types=1);

namespace Tests\Unit\Support\Net;

use App\Support\Net\SafeOutboundUrl;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

/**
 * SSRF guard policy: scheme, host, DNS, and private/reserved-address checks
 * shared by RSS sync, SIPP sync, and the WordPress importer (AUD-02/04).
 */
class SafeOutboundUrlTest extends TestCase
{
    public function test_accepts_public_https_url(): void
    {
        $result = SafeOutboundUrl::validate('https://www.pn-tanahgrogot.go.id/feed');

        $this->assertSame('www.pn-tanahgrogot.go.id', $result['host']);
    }

    public function test_accepts_public_ip_literal(): void
    {
        $result = SafeOutboundUrl::validate('https://1.1.1.1/feed');

        $this->assertSame(['1.1.1.1'], $result['addresses']);
    }

    public function test_require_https_rejects_http(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://www.pn-tanahgrogot.go.id/feed', requireHttps: true);
    }

    public function test_rejects_missing_scheme_or_host(): void
    {
        foreach (['ftp://example.com/feed', '/feed', 'https://', 'javascript:alert(1)'] as $bad) {
            try {
                SafeOutboundUrl::validate($bad);
                $this->fail("Expected rejection for {$bad}");
            } catch (InvalidArgumentException) {
                // expected
            }
        }

        $this->assertTrue(true);
    }

    public function test_rejects_localhost_and_dot_local_hosts(): void
    {
        foreach (['http://localhost', 'http://localhost:8000', 'https://intranet.local', 'https://foo.localhost/x'] as $bad) {
            try {
                SafeOutboundUrl::validate($bad);
                $this->fail("Expected rejection for {$bad}");
            } catch (InvalidArgumentException) {
                // expected
            }
        }

        $this->assertTrue(true);
    }

    public function test_rejects_private_and_reserved_addresses(): void
    {
        $badAddresses = [
            'http://127.0.0.1/',       // loopback
            'http://10.0.0.5/',        // private 10/8
            'http://172.16.0.1/',      // private 172.16/12
            'http://192.168.1.1/',     // private 192.168/16
            'http://169.254.169.254/', // link-local / cloud metadata
            'http://0.0.0.0/',
        ];

        foreach ($badAddresses as $bad) {
            try {
                SafeOutboundUrl::validate($bad);
                $this->fail("Expected rejection for {$bad}");
            } catch (InvalidArgumentException) {
                // expected
            }
        }

        $this->assertTrue(true);
    }

    public function test_rejects_ipv4_encoded_private_forms(): void
    {
        // Decimal/hex-obfuscated loopback must still fail.
        foreach (['http://2130706433/', 'http://0x7f000001/'] as $bad) {
            try {
                SafeOutboundUrl::validate($bad);
                $this->fail("Expected rejection for {$bad}");
            } catch (InvalidArgumentException) {
                // expected
            }
        }

        $this->assertTrue(true);
    }
}
