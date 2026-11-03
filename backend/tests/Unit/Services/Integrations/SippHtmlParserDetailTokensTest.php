<?php

namespace Tests\Unit\Services\Integrations;

use App\Services\Integrations\Sipp\SippHtmlParser;
use Tests\TestCase;

class SippHtmlParserDetailTokensTest extends TestCase
{
    private function listing(string $rows): string
    {
        return <<<HTML
        <html><body>
        <table id="tablePerkaraAll">
            <tr><td>No</td><td>Tanggal Sidang</td><td>Nomor Perkara</td><td>Sidang Keliling</td><td>Ruangan</td><td>Agenda</td><td>Detil</td></tr>
            {$rows}
        </table>
        </body></html>
        HTML;
    }

    public function test_maps_case_numbers_to_their_detail_token(): void
    {
        $html = $this->listing(
            '<tr><td>1</td><td>Selasa, 03 Nov. 2026</td><td>200/Pid.Sus/2026/PN Tgt</td><td>TIDAK</td>'
                .'<td>Koesoemah Atmadja</td><td>Pengucapan putusan</td>'
                .'<td>[<a href="#" onclick="detilSidang(\'dG9rZW4x\')">Detil</a>]</td></tr>'
        );

        $this->assertSame(
            ['200/pid.sus/2026/pn tgt' => 'dG9rZW4x'],
            (new SippHtmlParser)->detailTokens($html),
        );
    }

    public function test_handles_rows_without_a_date_column(): void
    {
        $html = $this->listing(
            '<tr><td>1</td><td>41/Pdt.G/2026/PN Tgt</td><td>TIDAK</td><td>Ruang 2</td><td>Sidang pertama</td>'
                .'<td>[<a href="#" onclick="detilSidang(\'dG9rZW4y\')">Detil</a>]</td></tr>'
        );

        $this->assertSame(
            ['41/pdt.g/2026/pn tgt' => 'dG9rZW4y'],
            (new SippHtmlParser)->detailTokens($html),
        );
    }

    public function test_ignores_rows_without_a_detail_link(): void
    {
        $html = $this->listing(
            '<tr><td>1</td><td>Selasa, 03 Nov. 2026</td><td>200/Pid.Sus/2026/PN Tgt</td><td>TIDAK</td>'
                .'<td>Ruang</td><td>Agenda</td><td>-</td></tr>'
        );

        $this->assertSame([], (new SippHtmlParser)->detailTokens($html));
    }

    public function test_returns_nothing_when_the_schedule_table_is_absent(): void
    {
        $this->assertSame([], (new SippHtmlParser)->detailTokens('<html><body>maintenance</body></html>'));
        $this->assertSame([], (new SippHtmlParser)->detailTokens(''));
    }
}
