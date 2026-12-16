<?php

namespace App\Support\Net;

use InvalidArgumentException;

/**
 * Validates outbound-fetch URLs against SSRF: scheme policy, host checks, DNS
 * resolution, and private/reserved-address rejection. Shared by the RSS sync,
 * SIPP sync, and WordPress importer integrations. Policy mirrors the check
 * previously inlined in WordPressImportController::validateImportBaseUrl.
 */
final class SafeOutboundUrl
{
    /**
     * Validate a URL and return HTTP client options with the resolved DNS
     * pinned via CURLOPT_RESOLVE, closing the DNS-rebinding TOCTOU window
     * between validation and fetch (AUD-39).
     *
     * @param  array<string, string>  $dnsFallback  public IPv4 lists keyed by HTTPS hostname
     * @param  list<string>  $allowedPrivateHosts  exact hostnames exempt from the private-range rejection
     * @return array{allow_redirects: false, curl: array<int, list<string>>}
     *
     * @throws InvalidArgumentException when the URL must not be fetched
     */
    public static function fetchOptions(string $url, array $allowedPrivateHosts = [], array $dnsFallback = []): array
    {
        $result = self::validate($url, false, $allowedPrivateHosts, $dnsFallback);

        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        // Pin the exact connect target: an explicit URL port, else the scheme
        // default. Pinning scheme-default 443 for https://host:8443 would emit
        // a host:443 entry curl never uses, leaving the real connect unpinned.
        $port = parse_url($url, PHP_URL_PORT) ?? ($scheme === 'https' ? 443 : 80);

        $resolve = self::buildResolvePin($result['host'], (int) $port, $result['addresses']);

        return ['allow_redirects' => false, 'curl' => [CURLOPT_RESOLVE => $resolve]];
    }

    /**
     * Build the CURLOPT_RESOLVE pin for one host.
     *
     * One entry per host:port, with every validated address comma-separated
     * inside it — curl honours a single entry per host:port and drops the rest
     * (observed: the last one wins), so one entry per address pinned a
     * dual-stack host to whichever family came last and failed the fetch
     * instead of falling back. Inside the entry, curl also needs IPv6 literals
     * bracketed (host field and address field both): the plain
     * `host:port:addr` form is rejected outright with "Could not parse
     * CURLOPT_RESOLVE entry".
     *
     * Test seam for the pin shape, which is otherwise only reachable through a
     * DNS lookup. Callers must pass addresses that already passed validate().
     *
     * @param  list<string>  $addresses  addresses that already passed validate()
     * @return list<string>
     */
    public static function buildResolvePin(string $host, int $port, array $addresses): array
    {
        foreach ($addresses as $address) {
            // A comma or a bracket in an address would corrupt the pin, so fail
            // loudly in development rather than emitting a widened entry.
            assert(filter_var($address, FILTER_VALIDATE_IP) !== false);
        }

        if ($addresses === []) {
            return [];
        }

        $pinned = implode(',', array_map(
            static fn (string $address): string => self::bracketIfIpv6Literal($address),
            $addresses,
        ));

        return [self::bracketIfIpv6Literal($host).":{$port}:".$pinned];
    }

    /**
     * curl's CURLOPT_RESOLVE parser needs IPv6 literals bracketed.
     */
    private static function bracketIfIpv6Literal(string $value): string
    {
        return str_contains($value, ':') ? "[{$value}]" : $value;
    }

    /**
     * Validate a URL before an outbound HTTP request.
     *
     * Private-range addresses are rejected unless the URL host is listed in
     * $allowedPrivateHosts — the escape hatch for integrations that only exist
     * on an office LAN (SIPP). Matching is exact (case-insensitive) and
     * per-host, so one allowlisted name never widens the policy for others.
     * Reserved space (loopback, link-local) is never exemptible.
     *
     * @param  array<string, string>  $dnsFallback  public IPv4 lists keyed by HTTPS hostname
     * @param  list<string>  $allowedPrivateHosts  exact hostnames exempt from the private-range rejection
     * @return array{host: string, addresses: list<string>} lowercased host and
     *                                                      its resolved addresses (never empty — unresolvable hosts are rejected)
     *
     * @throws InvalidArgumentException when the URL must not be fetched
     */
    public static function validate(string $url, bool $requireHttps = false, array $allowedPrivateHosts = [], array $dnsFallback = []): array
    {
        $allowedPrivateHosts = self::normalizeHostAllowlist($allowedPrivateHosts);
        $parts = parse_url($url);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));

        // parse_url returns IPv6 hosts with brackets ('[::1]'); unbracket so
        // the IP-range checks and literal detection see the raw address.
        if (str_starts_with($host, '[') && str_ends_with($host, ']')) {
            $host = substr($host, 1, -1);
        }

        $allowed = $requireHttps ? ['https'] : ['http', 'https'];

        if (! in_array($scheme, $allowed, true) || $host === '') {
            throw new InvalidArgumentException($requireHttps
                ? 'URL harus menggunakan HTTPS.'
                : 'URL tidak valid: skema atau host tidak boleh kosong.');
        }

        if ($host === 'localhost' || str_ends_with($host, '.localhost') || str_ends_with($host, '.local')) {
            throw new InvalidArgumentException('URL tidak boleh mengarah ke host lokal/internal.');
        }

        // Resolve DNS up-front; reject any private/reserved address (v4 AND
        // v6). A URL is only fetchable when every resolved address passes.
        // AUD-23: gethostbynamel() is IPv4-only and would let a hostname with
        // an internal AAAA record pass validation — use dns_get_record instead.
        if (filter_var($host, FILTER_VALIDATE_IP)) {
            $addresses = [$host];
        } else {
            $addresses = [];
            $records = @dns_get_record($host, DNS_A | DNS_AAAA);
            foreach (is_array($records) ? $records : [] as $record) {
                $address = $record['ip'] ?? $record['ipv6'] ?? null;
                if (is_string($address)) {
                    $addresses[] = $address;
                }
            }
        }

        // Integer/hex-encoded IPv4 forms (e.g. 2130706433, 0x7f000001) evade
        // FILTER_VALIDATE_IP and may not resolve via DNS; decode them so the
        // private/reserved range check still applies.
        if (! $addresses) {
            // NB: do not use match(true) here — preg_match() returns int(1),
            // and match compares strictly (1 === true is false), silently
            // selecting the default arm and skipping the decode.
            $decoded = (ctype_digit($host) || preg_match('/^0x[0-9a-f]+$/i', $host) === 1)
                ? self::decodeNumericHost($host)
                : [];
            if ($decoded !== []) {
                $addresses = $decoded;
            }
        }

        // Never replace a DNS answer, including one that fails the policy below.
        if ($addresses === [] && $scheme === 'https' && ($parts['port'] ?? 443) === 443
            && ! isset($parts['user']) && ! empty($dnsFallback[$host])) {
            foreach (explode(',', $dnsFallback[$host]) as $ip) {
                $ip = trim($ip);
                if (! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_GLOBAL_RANGE)) {
                    throw new InvalidArgumentException('DNS fallback requires public IPv4 addresses.');
                }
                $addresses[] = $ip;
            }
        }

        foreach ($addresses ?: [] as $address) {
            if (self::addressIsForbidden($address, $host, $allowedPrivateHosts)) {
                throw new InvalidArgumentException('URL tidak boleh mengarah ke alamat privat/internal.');
            }
        }

        // Fail closed when the hostname resolves to nothing at validation
        // time: an empty address list means no private-range check ran AND no
        // CURLOPT_RESOLVE pin will be emitted, so the fetch would resolve
        // fresh DNS at connect time (DNS-rebinding window stays open).
        if ($addresses === []) {
            throw new InvalidArgumentException('URL tidak valid: hostname tidak dapat di-resolve.');
        }

        return ['host' => $host, 'addresses' => $addresses];
    }

    /**
     * Policy for a single resolved address: reserved space (loopback,
     * link-local, broadcast) is always forbidden; private space (RFC1918, ULA)
     * is forbidden unless the URL host was explicitly allowlisted.
     *
     * The two flag checks are deliberately separate — FILTER_FLAG_NO_RES_RANGE
     * does not cover 192.168.0.0/16 or fc00::/7, and lumping them together
     * would make loopback exemptible along with the LAN.
     *
     * @param  list<string>  $allowedPrivateHosts  normalized allowlist
     */
    private static function addressIsForbidden(string $address, string $host, array $allowedPrivateHosts): bool
    {
        if (filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_RES_RANGE) === false) {
            return true;
        }

        if (filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE) !== false) {
            return false;
        }

        return ! in_array($host, $allowedPrivateHosts, true);
    }

    /**
     * Lowercase, trim and drop empty allowlist entries. Normalizing here keeps
     * matching reliable: an unnormalized entry would silently miss and fail
     * closed (host stays rejected) instead of surfacing as a config error.
     *
     * @param  array<int, mixed>  $hosts
     * @return list<string>
     */
    private static function normalizeHostAllowlist(array $hosts): array
    {
        $normalized = array_map(
            static fn ($host): string => strtolower(trim((string) $host)),
            array_values($hosts),
        );

        return array_values(array_filter($normalized, static fn (string $host): bool => $host !== ''));
    }

    /**
     * Decode an integer or hex IPv4 host (decimal or 0x-prefixed) into a
     * dotted-quad address, or return nothing when out of range.
     *
     * @return list<string>
     */
    private static function decodeNumericHost(string $host): array
    {
        $long = preg_match('/^0x[0-9a-f]+$/i', $host)
            ? hexdec(substr($host, 2))
            : (ctype_digit($host) ? (int) $host : -1);

        if ($long <= 0 || $long > 0xFFFFFFFF) {
            return [];
        }

        $quad = long2ip($long);

        return $quad === false ? [] : [$quad];
    }
}
