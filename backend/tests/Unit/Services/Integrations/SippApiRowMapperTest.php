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

    public function test_external_id_is_the_case_and_date_identity(): void
    {
        // A hearing is identified by case number + date only. Time and agenda
        // move between fetches (adjournments, re-scheduling) and must never
        // produce a second row — the old hash included both and did.
        $item = [
            'no_perkara' => '35/Pdt.G/2026/PN Tgt',
            'tanggal' => '2026-07-07',
            'jam_mulai' => '10:00:00',
            'agenda' => 'Sidang Pertama',
        ];

        $row = SippApiRowMapper::toRow($item, 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame(sha1('35/Pdt.G/2026/PN Tgt|2026-07-07'), $row['external_id']);

        $moved = SippApiRowMapper::toRow([
            'no_perkara' => '35/Pdt.G/2026/PN Tgt',
            'tanggal' => '2026-07-07',
            'jam_mulai' => '14:15:00',
            'agenda' => 'Putusan',
        ], 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame($row['external_id'], $moved['external_id'], 'Time and agenda must not change the identity.');
    }

    public function test_null_time_and_agenda_do_not_change_the_identity(): void
    {
        $row = SippApiRowMapper::toRow([
            'no_perkara' => '12/Pid.B/2026/PN Tgt',
            'tanggal' => '2026-07-07',
            'jam_mulai' => null,
            'agenda' => null,
        ], 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame(sha1('12/Pid.B/2026/PN Tgt|2026-07-07'), $row['external_id']);
    }

    public function test_case_number_whitespace_is_trimmed_in_the_identity(): void
    {
        $row = SippApiRowMapper::toRow([
            'no_perkara' => '  12/Pid.B/2026/PN Tgt  ',
            'tanggal' => '2026-07-07',
            'jam_mulai' => '09:00:00',
            'agenda' => 'Sidang',
        ], 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame(sha1('12/Pid.B/2026/PN Tgt|2026-07-07'), $row['external_id']);
    }

    public function test_party_markup_is_normalized_into_plain_text(): void
    {
        // SIPP's JSON API returns HTML in `pihak`: <br /> separates multiple
        // defendants. Stored verbatim it reaches the public site, where React
        // escapes text children and the tags render literally.
        $row = SippApiRowMapper::toRow([
            'no_perkara' => '217/Pid.Sus/2026/PN Tgt',
            'tanggal' => '2026-10-15',
            'jam_mulai' => '12:30:00',
            'agenda' => 'Tuntutan Pidana dari Penuntut Umum',
            'ruangan' => 'Koesoemah Atmadja',
            'pihak_dipublikasikan' => true,
            'pihak_label' => 'Terdakwa',
            'pihak' => '1.SYAFRUDIN Als UDIN Bin BARSUNI<br />2.MUHAMAD HANDOYO HADI ALS YOYO BIN RIDAN SUPARJO',
        ], 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame(
            "Terdakwa: 1.SYAFRUDIN Als UDIN Bin BARSUNI\n2.MUHAMAD HANDOYO HADI ALS YOYO BIN RIDAN SUPARJO",
            $row['parties_summary'],
        );
    }

    public static function partyMarkupProvider(): array
    {
        return [
            'br' => ['A<br>B', "A\nB"],
            'self-closing br' => ['A<br/>B', "A\nB"],
            'spaced br' => ['A<br />B', "A\nB"],
            'uppercase br' => ['A<BR />B', "A\nB"],
            'br with attributes' => ['A<br class="line" />B', "A\nB"],
            'entity ampersand' => ['A &amp; B', 'A & B'],
            'non-breaking space' => ['A&nbsp;B', 'A B'],
            'other tags stripped' => ['A <b>tebal</b> B', 'A tebal B'],
            'surrounding whitespace trimmed' => ['  A  <br />  B  ', "A\nB"],
            'markup only becomes null' => ['<br />', null],
            'blank becomes null' => ['   ', null],
        ];
    }

    #[DataProvider('partyMarkupProvider')]
    public function test_party_markup_variants_are_normalized(string $pihak, ?string $expected): void
    {
        $row = SippApiRowMapper::toRow([
            'no_perkara' => '1/Pid.B/2026/PN Tgt',
            'tanggal' => '2026-10-15',
            'jam_mulai' => '09:00:00',
            'agenda' => 'Sidang',
            'pihak_dipublikasikan' => true,
            'pihak_label' => null,
            'pihak' => $pihak,
        ], 'https://1.1.1.1/api/v1/jadwal-sidang');

        $this->assertSame($expected, $row['parties_summary']);
    }

    public function test_case_type_follows_the_official_classification_ranges(): void
    {
        $this->assertSame('perdata', SippApiRowMapper::caseTypeForClassification(1));
        $this->assertSame('perdata', SippApiRowMapper::caseTypeForClassification(100));
        $this->assertSame('pidana', SippApiRowMapper::caseTypeForClassification(111));
        $this->assertSame('pidana', SippApiRowMapper::caseTypeForClassification(118));
        $this->assertNull(SippApiRowMapper::caseTypeForClassification(0));
        $this->assertNull(SippApiRowMapper::caseTypeForClassification(105));
    }

    public function test_statistics_row_skips_suppressed_and_unknown_classifications(): void
    {
        $suppressed = SippApiRowMapper::statisticsRowFromApi([
            'klasifikasi' => 118,
            'nama' => 'Pidana Anak',
            'disuppress' => true,
        ], '2026-07');

        $this->assertNull($suppressed);

        $unknown = SippApiRowMapper::statisticsRowFromApi([
            'klasifikasi' => 105,
            'nama' => 'Abstrak',
            'sisa' => 3,
        ], '2026-07');

        $this->assertNull($unknown);
    }

    public function test_statistics_row_maps_the_full_sipp_figures(): void
    {
        $row = SippApiRowMapper::statisticsRowFromApi([
            'klasifikasi' => 111,
            'nama' => 'Penipuan',
            'sisa_bulan_lalu' => 2,
            'masuk' => 5,
            'putus' => 1,
            'putus_sudah_minutasi' => 1,
            'belum_minutasi' => 0,
            'sisa' => 6,
            'disuppress' => false,
        ], '2026-07');

        $this->assertSame([
            'period' => '2026-07',
            'case_type' => 'pidana',
            'classification' => 'Penipuan',
            'sisa_bulan_lalu' => 2,
            'perkara_masuk' => 5,
            'putus' => 1,
            'minutasi' => 1,
            'belum_minutasi' => 0,
            'sisa' => 6,
        ], $row);
    }
}
