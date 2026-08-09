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
     * Validate a URL before an outbound HTTP request.
     *
     * @return array{host: string, addresses: list<string>} lowercased host and
     *                                                      its resolved addresses (empty when DNS yields nothing)
     *
     * @throws InvalidArgumentException when the URL must not be fetched
     */
    public static function validate(string $url, bool $requireHttps = false): array
    {
        $parts = parse_url($url);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));

        $allowed = $requireHttps ? ['https'] : ['http', 'https'];

        if (! in_array($scheme, $allowed, true) || $host === '') {
            throw new InvalidArgumentException($requireHttps
                ? 'URL harus menggunakan HTTPS.'
                : 'URL tidak valid: skema atau host tidak boleh kosong.');
        }

        if ($host === 'localhost' || str_ends_with($host, '.localhost') || str_ends_with($host, '.local')) {
            throw new InvalidArgumentException('URL tidak boleh mengarah ke host lokal/internal.');
        }

        // Resolve DNS up-front; reject any private/reserved address. A URL is
        // only fetchable when every resolved address passes. Note: DNS failure
        // yields false (not []) — treat both as "nothing resolved".
        $addresses = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : gethostbynamel($host);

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

        return ['host' => $host, 'addresses' => $addresses ?: []];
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
