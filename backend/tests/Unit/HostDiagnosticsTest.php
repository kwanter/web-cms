<?php

namespace Tests\Unit;

use App\Support\Net\HostDiagnostics;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class HostDiagnosticsTest extends TestCase
{
    public static function resolutionProvider(): array
    {
        return [
            'private ip' => [
                ['192.168.5.11'],
                'sipp.example.go.id resolves to private address(es) 192.168.5.11; unreachable from public hosting',
            ],
            'public ip' => [
                ['38.210.84.2'],
                'sipp.example.go.id resolves to 38.210.84.2',
            ],
            'mixed' => [
                ['192.168.5.11', '38.210.84.2'],
                'sipp.example.go.id resolves to private address(es) 192.168.5.11, 38.210.84.2; unreachable from public hosting',
            ],
            'empty' => [
                [],
                'DNS lookup for sipp.example.go.id returned no addresses',
            ],
        ];
    }

    #[DataProvider('resolutionProvider')]
    public function test_describes_what_the_host_resolves_to(array $addresses, string $expected): void
    {
        $this->assertSame(
            $expected,
            HostDiagnostics::describe('https://sipp.example.go.id/list_jadwal_sidang', resolver: fn (): array => $addresses),
        );
    }

    public function test_ip_literal_hosts_yield_no_note(): void
    {
        $this->assertNull(HostDiagnostics::describe('https://1.1.1.1/list_jadwal_sidang', resolver: fn (): array => ['1.1.1.1']));
    }

    public function test_unparseable_urls_yield_no_note(): void
    {
        $this->assertNull(HostDiagnostics::describe('not a url', resolver: fn (): array => ['192.168.5.11']));
    }
}
