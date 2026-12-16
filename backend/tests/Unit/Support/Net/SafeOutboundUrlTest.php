<?php

namespace Tests\Unit\Support\Net;

use App\Support\Net\SafeOutboundUrl;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class SafeOutboundUrlTest extends TestCase
{
    public function test_fallback_never_replaces_an_existing_address_or_rescues_a_forbidden_one(): void
    {
        $fallback = ['1.1.1.1' => '8.8.8.8', '127.0.0.1' => '8.8.8.8'];
        $options = SafeOutboundUrl::fetchOptions('https://1.1.1.1/feed', dnsFallback: $fallback);
        $this->assertSame(['1.1.1.1:443:1.1.1.1'], $options['curl'][CURLOPT_RESOLVE]);

        $this->expectException(InvalidArgumentException::class);
        SafeOutboundUrl::fetchOptions('https://127.0.0.1/feed', dnsFallback: $fallback);
    }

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

    public function test_rejects_private_literal_by_default(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://192.168.5.11/list_jadwal_sidang');
    }

    public function test_allowlisted_host_may_resolve_to_a_private_address(): void
    {
        // Office-LAN runner: SIPP only answers on its private address, so the
        // operator opts that one hostname out of the private-range rejection.
        $result = SafeOutboundUrl::validate('http://192.168.5.11/list_jadwal_sidang', false, ['192.168.5.11']);

        $this->assertSame('192.168.5.11', $result['host']);
        $this->assertSame(['192.168.5.11'], $result['addresses']);
    }

    public function test_allowlist_entries_are_trimmed_and_empties_ignored(): void
    {
        $result = SafeOutboundUrl::validate('http://192.168.5.11/feed', false, [' 192.168.5.11 ', '', '  ']);

        $this->assertSame('192.168.5.11', $result['host']);
    }

    public function test_allowlist_is_scoped_to_the_listed_host(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://192.168.5.12/feed', false, ['192.168.5.11']);
    }

    public function test_allowlist_never_exempts_reserved_space(): void
    {
        // Only RFC1918/ULA space is exemptible: a listed host must never reach
        // reserved space (loopback, link-local, unspecified, IPv4-mapped),
        // which are the classic SSRF pivot targets.
        $cases = [
            ['http://127.0.0.1/feed', '127.0.0.1'],
            ['http://0.0.0.0/feed', '0.0.0.0'],
            ['http://169.254.1.1/feed', '169.254.1.1'],
            ['http://[::1]/feed', '::1'],
            ['http://[fe80::1]/feed', 'fe80::1'],
            ['http://[::ffff:127.0.0.1]/feed', '::ffff:127.0.0.1'],
        ];

        foreach ($cases as [$url, $allowlisted]) {
            try {
                SafeOutboundUrl::validate($url, false, [$allowlisted]);
                $this->fail("Expected {$url} to stay rejected even when allowlisted.");
            } catch (InvalidArgumentException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function test_hostname_allowlist_entry_does_not_exempt_an_ip_literal_url(): void
    {
        // The documented deployment allowlists the hostname (the form the SIPP
        // URL setting uses). Matching is exact, so an operator who points the
        // setting at the bare address must allowlist that address instead — a
        // mismatch fails closed rather than widening the exemption.
        $this->expectException(InvalidArgumentException::class);

        SafeOutboundUrl::validate('http://192.168.5.11/feed', false, ['sipp.pn-tanahgrogot.go.id']);
    }

    public function test_allowlist_exempts_ipv6_ula(): void
    {
        $result = SafeOutboundUrl::validate('http://[fd00::1]/feed', false, ['fd00::1']);

        $this->assertSame('fd00::1', $result['host']);
        $this->assertContains('fd00::1', $result['addresses']);
    }

    public function test_allowlist_matching_is_case_insensitive(): void
    {
        $result = SafeOutboundUrl::validate('http://[fd00::1]/feed', false, ['FD00::1']);

        $this->assertSame('fd00::1', $result['host']);
    }

    public function test_fetch_options_still_pins_dns_for_an_allowlisted_private_host(): void
    {
        // The exemption relaxes the address-range policy only: the DNS pin and
        // the redirect ban still apply, so the SSRF TOCTOU window stays closed.
        $opts = SafeOutboundUrl::fetchOptions('http://192.168.5.11/list_jadwal_sidang', ['192.168.5.11']);

        $this->assertFalse($opts['allow_redirects']);
        $this->assertContains('192.168.5.11:80:192.168.5.11', $opts['curl'][CURLOPT_RESOLVE]);
    }

    public function test_fetch_options_brackets_ipv6_addresses_in_the_resolve_pin(): void
    {
        // curl's CURLOPT_RESOLVE parser requires bracketed IPv6 literals: the
        // unbracketed host:port:addr form is rejected outright ("Could not
        // parse CURLOPT_RESOLVE entry"), which fails the whole request for any
        // host that resolves to an IPv6 address.
        $opts = SafeOutboundUrl::fetchOptions('https://[2606:4700:4700::1111]/feed');

        $this->assertContains(
            '[2606:4700:4700::1111]:443:[2606:4700:4700::1111]',
            $opts['curl'][CURLOPT_RESOLVE],
        );
    }

    public function test_resolve_pin_uses_one_comma_separated_entry_per_host_port(): void
    {
        // curl honours only one CURLOPT_RESOLVE entry per host:port and ignores
        // the rest — emitting one entry per address made a dual-stack host pin
        // to whichever family came last, so an unreachable family failed the
        // whole fetch instead of falling back. All validated addresses must
        // ride in a single entry.
        $pin = SafeOutboundUrl::buildResolvePin('example.com', 443, ['1.1.1.1', '2606:4700:4700::1111']);

        $this->assertSame(['example.com:443:1.1.1.1,[2606:4700:4700::1111]'], $pin);
    }

    public function test_resolve_pin_brackets_an_ipv6_literal_host(): void
    {
        $pin = SafeOutboundUrl::buildResolvePin('2606:4700:4700::1111', 443, ['2606:4700:4700::1111']);

        $this->assertSame(['[2606:4700:4700::1111]:443:[2606:4700:4700::1111]'], $pin);
    }

    public function test_resolve_pin_brackets_both_fields_on_a_non_default_port(): void
    {
        // Interaction of the two fixed defects: bracketing must survive the
        // explicit-port branch.
        $pin = SafeOutboundUrl::buildResolvePin('2606:4700:4700::1111', 8443, ['2606:4700:4700::1111']);

        $this->assertSame(['[2606:4700:4700::1111]:8443:[2606:4700:4700::1111]'], $pin);
    }

    public function test_resolve_pin_keeps_ipv4_entries_unchanged(): void
    {
        $this->assertSame(['1.1.1.1:80:1.1.1.1'], SafeOutboundUrl::buildResolvePin('1.1.1.1', 80, ['1.1.1.1']));
    }

    public function test_resolve_pin_is_empty_without_addresses(): void
    {
        $this->assertSame([], SafeOutboundUrl::buildResolvePin('example.com', 443, []));
    }
}
