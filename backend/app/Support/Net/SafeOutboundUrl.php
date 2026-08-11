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
     * @return array{allow_redirects: false, curl: array<int, list<string>>}
     *
     * @throws InvalidArgumentException when the URL must not be fetched
     */
    public static function fetchOptions(string $url): array
    {
        $result = self::validate($url);

        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        // Pin the exact connect target: an explicit URL port, else the scheme
        // default. Pinning scheme-default 443 for https://host:8443 would emit
        // a host:443 entry curl never uses, leaving the real connect unpinned.
        $port = parse_url($url, PHP_URL_PORT) ?? ($scheme === 'https' ? 443 : 80);

        $resolve = [];
        foreach ($result['addresses'] as $ip) {
            $resolve[] = "{$result['host']}:{$port}:{$ip}";
        }

        return ['allow_redirects' => false, 'curl' => [CURLOPT_RESOLVE => $resolve]];
    }

    /**
     * Validate a URL before an outbound HTTP request.
     *
     * @return array{host: string, addresses: list<string>} lowercased host and
     *                                                      its resolved addresses (never empty — unresolvable hosts are rejected)
     *
     * @throws InvalidArgumentException when the URL must not be fetched
     */
    public static function validate(string $url, bool $requireHttps = false): array
    {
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

        foreach ($addresses ?: [] as $address) {
            if (! filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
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
