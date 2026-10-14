<?php

declare(strict_types=1);

namespace App\Support\Net;

/**
 * Post-mortem context for failed outbound fetches: what the hostname resolved
 * to when the failure happened. Pure over an injectable resolver so tests
 * never touch real DNS.
 */
final class HostDiagnostics
{
    /**
     * @param  (callable(string): list<string>)|null  $resolver  hostname -> resolved IP list
     * @return string|null null when nothing useful can be added (unparseable
     *                     URL, or the host is already an IP literal).
     */
    public static function describe(string $url, ?callable $resolver = null): ?string
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));

        if ($host === '' || filter_var($host, FILTER_VALIDATE_IP)) {
            // An IP literal tells the operator nothing new.
            return null;
        }

        $addresses = $resolver !== null
            ? $resolver($host)
            : array_values(array_filter(array_map(
                fn (array $record): ?string => isset($record['ip']) && is_string($record['ip']) ? $record['ip'] : null,
                @dns_get_record($host, DNS_A) ?: [],
            )));

        if ($addresses === []) {
            return "DNS lookup for {$host} returned no addresses";
        }

        $private = array_values(array_filter(
            $addresses,
            fn (string $ip): bool => ! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE),
        ));

        $list = implode(', ', $addresses);

        return $private === []
            ? "{$host} resolves to {$list}"
            : "{$host} resolves to private address(es) {$list}; unreachable from public hosting";
    }
}
