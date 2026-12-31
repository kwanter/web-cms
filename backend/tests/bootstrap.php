<?php

declare(strict_types=1);

namespace App\Support\Net;

require dirname(__DIR__).'/vendor/autoload.php';

/**
 * Http::fake() intercepts HTTP only after host validation. Supply stable DNS
 * answers for those fixtures in the network helpers' namespace, in PHPUnit only.
 * The real address checks, connection pinning and diagnostics still run.
 *
 * @return list<array<string, mixed>>|false
 */
function dns_get_record(string $hostname, int $type): array|false
{
    if (in_array($hostname, ['example.com', 'www.youtube.com', 'www.googleapis.com', 'sipp.pn-tanahgrogot.go.id'], true)) {
        return ($type & DNS_A) === 0 ? [] : [['host' => $hostname, 'type' => 'A', 'ip' => '1.1.1.1']];
    }

    return \dns_get_record($hostname, $type);
}
