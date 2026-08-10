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
}
