<?php

namespace Tests\Unit\Services\Integrations;

use App\Services\Integrations\Sipp\SippApiRowMapper;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SippApiRowMapperTest extends TestCase
{
    public static function itemProvider(): array
    {
        return [
            'published party' => [
                [
                    'no_perkara' => '35/Pdt.G/2026/PN Tgt',
                    'jenis_perkara' => 'Perceraian',
                    'tanggal' => '2026-07-07',
                    'jam_mulai' => '10:00:00',
                    'agenda' => 'Sidang Pertama',
                    'ruangan' => 'Koesoemah Atmadja',
                    'pihak_dipublikasikan' => true,
                    'pihak_label' => 'Pihak',
                    'pihak' => 'H. Ahmad bin Hasan',
                ],
                '10:00',
                'Pihak: H. Ahmad bin Hasan',
            ],
            'withheld party' => [
                [
                    'no_perkara' => '12/Pid.B/2026/PN Tgt',
                    'tanggal' => '2026-07-07',
                    'jam_mulai' => null,
                    'agenda' => null,
                    'ruangan' => null,
                    'pihak_dipublikasikan' => false,
                    'pihak_label' => null,
                    'pihak' => null,
                ],
                null,
                null,
            ],
        ];
    }

    #[DataProvider('itemProvider')]
    public function test_maps_an_api_item_onto_the_sipp_schedule_row_shape(
        array $item,
        ?string $expectedTime,
        ?string $expectedParties,
    ): void {
        $row = SippApiRowMapper::toRow($item, 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame($item['no_perkara'], $row['case_number']);
        $this->assertSame($item['tanggal'], $row['hearing_date']);
        $this->assertSame($expectedTime, $row['hearing_time']);
        $this->assertSame($item['agenda'] ?? null, $row['agenda']);
        $this->assertSame($item['ruangan'] ?? null, $row['courtroom']);
        $this->assertSame($expectedParties, $row['parties_summary']);
        $this->assertSame('https://1.1.1.1/api/v1/jadwal-sidang', $row['source_url']);
        $this->assertSame($item, $row['raw_payload']);
        $this->assertTrue($row['is_active']);
    }

    public function test_external_id_matches_the_html_parser_formula(): void
    {
        // Same case/date/time/agenda must produce the same identity the HTML
        // scraper uses, so switching sources reconciles instead of duplicating.
        $item = [
            'no_perkara' => '35/Pdt.G/2026/PN Tgt',
            'tanggal' => '2026-07-07',
            'jam_mulai' => '10:00:00',
            'agenda' => 'Sidang Pertama',
        ];

        $row = SippApiRowMapper::toRow($item, 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame(
            sha1(implode('|', ['35/Pdt.G/2026/PN Tgt', '2026-07-07', '10:00', 'Sidang Pertama'])),
            $row['external_id'],
        );
    }

    public function test_null_fields_use_empty_strings_in_the_identity_hash(): void
    {
        $row = SippApiRowMapper::toRow([
            'no_perkara' => '12/Pid.B/2026/PN Tgt',
            'tanggal' => '2026-07-07',
            'jam_mulai' => null,
            'agenda' => null,
        ], 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame(
            sha1(implode('|', ['12/Pid.B/2026/PN Tgt', '2026-07-07', '', ''])),
            $row['external_id'],
        );
    }
}
