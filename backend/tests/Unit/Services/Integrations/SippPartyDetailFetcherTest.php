<?php

namespace Tests\Unit\Services\Integrations;

use App\Services\Integrations\Sipp\SippPartyDetailFetcher;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SippPartyDetailFetcherTest extends TestCase
{
    private const LISTING = 'https://sipp.test/list_jadwal_sidang/search/1/03/11/2026';

    private const DETAIL = 'https://sipp.test/detil_jadwal_sidang/tok';

    private const RENDER = 'https://sipp.test/index.php/detil_jadwal_sidang';

    private function fetcher(int $maxFetches = 250): SippPartyDetailFetcher
    {
        // The SSRF guard resolves DNS; the fake host never needs to.
        return new SippPartyDetailFetcher(0, $maxFetches, fn (string $url): array => ['allow_redirects' => false]);
    }

    private function detailHtml(string $body): string
    {
        return <<<HTML
        <html><body>
        <table id="infoPerkara">
            <tr><td>Nomor Perkara</td><td>200/Pid.Sus/2026/PN Tgt</td></tr>
            <tr><td id="first-child">Terdakwa </td><td>{$body}</td></tr>
            <tr><td>Agenda</td><td>Pengucapan putusan</td></tr>
        </table>
        </body></html>
        HTML;
    }

    private function row(?string $parties = null): array
    {
        return [
            'case_number' => '200/Pid.Sus/2026/PN Tgt',
            'hearing_date' => '2026-11-03',
            'parties_summary' => $parties,
            'source_url' => self::LISTING,
        ];
    }

    public function test_preserves_defendant_capacity_and_name_line_breaks(): void
    {
        $parties = $this->fetcher()->partiesFromHtml(
            $this->detailHtml('1. M. RIZAL ZULMI Als RIZAL Bin M. SALEH H. M<br />2. RUDI Bin PAHARUDIN')
        );

        $this->assertSame("Terdakwa:\n1. M. RIZAL ZULMI Als RIZAL Bin M. SALEH H. M\n2. RUDI Bin PAHARUDIN", $parties);
    }

    public function test_collects_all_published_civil_party_groups(): void
    {
        $html = '<table id="infoPerkara">'
            .'<tr><td>Penggugat</td><td>Pihak A &amp; Rekan</td></tr>'
            .'<tr><td>Tergugat</td><td>Pihak B<br>Pihak C</td></tr>'
            .'<tr><td>Turut Tergugat</td><td>Pihak D</td></tr>'
            .'<tr><td>Agenda</td><td>Pembuktian</td></tr></table>';

        $this->assertSame(
            "Penggugat:\nPihak A & Rekan\nTergugat:\nPihak B\nPihak C\nTurut Tergugat:\nPihak D",
            $this->fetcher()->partiesFromHtml($html),
        );
    }

    public function test_skips_empty_groups_without_losing_later_parties(): void
    {
        $html = '<table id="infoPerkara">'
            .'<tr><td>Pihak</td><td>&nbsp;<br></td></tr>'
            .'<tr><td> pemohon : </td><td>Pihak A</td></tr>'
            .'<tr><td>TERMOHON</td><td>Pihak B</td></tr></table>';

        $this->assertSame("Pemohon:\nPihak A\nTermohon:\nPihak B", $this->fetcher()->partiesFromHtml($html));
    }

    public function test_keeps_generic_source_label_without_guessing_capacity(): void
    {
        $html = '<table id="infoPerkara"><tr><td>Para Pihak</td><td>Pihak A<br>Pihak B</td></tr></table>';

        $this->assertSame("Para Pihak:\nPihak A\nPihak B", $this->fetcher()->partiesFromHtml($html));
    }

    public function test_returns_null_when_sipp_withholds_the_names(): void
    {
        $civil = '<table id="infoPerkara"><tr><td>Nomor Perkara</td><td>67/Pdt.P/2026/PN Tgt</td></tr>'
            .'<tr><td>Pihak</td><td></td></tr></table>';

        $this->assertNull($this->fetcher()->partiesFromHtml($civil));
    }

    public function test_returns_null_for_a_page_without_the_detail_table(): void
    {
        $this->assertNull($this->fetcher()->partiesFromHtml('<html><body>maintenance</body></html>'));
        $this->assertNull($this->fetcher()->partiesFromHtml(''));
    }

    public function test_fills_missing_parties_through_the_two_step_flow(): void
    {
        Http::fake([
            'https://sipp.test/list*' => Http::response('<html></html>'),
            self::DETAIL => Http::response('', 302, ['Location' => self::RENDER]),
            self::RENDER => Http::response($this->detailHtml('SAMSURI Als SAM Bin HASAN')),
        ]);

        $result = $this->fetcher()->apply(
            [$this->row()],
            ['200/pid.sus/2026/pn tgt' => 'tok'],
            self::LISTING,
        );

        $this->assertSame("Terdakwa:\nSAMSURI Als SAM Bin HASAN", $result['rows'][0]['parties_summary']);
        $this->assertSame(1, $result['fetched']);
        $this->assertSame(1, $result['filled']);
        $this->assertSame([], $result['warnings']);
    }

    public function test_leaves_rows_that_already_have_parties_alone(): void
    {
        Http::fake();

        $rows = [$this->row('Negara vs Budi Santoso')];
        $result = $this->fetcher()->apply($rows, ['200/pid.sus/2026/pn tgt' => 'tok'], self::LISTING);

        $this->assertSame($rows, $result['rows']);
        $this->assertSame(0, $result['fetched']);
        Http::assertNothingSent();
    }

    public function test_keeps_the_empty_state_when_the_detail_has_no_names(): void
    {
        Http::fake([
            'https://sipp.test/list*' => Http::response('<html></html>'),
            self::DETAIL => Http::response('', 302, ['Location' => self::RENDER]),
            self::RENDER => Http::response('<table id="infoPerkara"><tr><td>Pihak</td><td></td></tr></table>'),
        ]);

        $result = $this->fetcher()->apply([$this->row()], ['200/pid.sus/2026/pn tgt' => 'tok'], self::LISTING);

        $this->assertNull($result['rows'][0]['parties_summary']);
        $this->assertSame(0, $result['filled']);
        $this->assertSame([], $result['warnings']);
    }

    public function test_warns_and_keeps_null_when_the_detail_page_fails(): void
    {
        Http::fake([
            'https://sipp.test/list*' => Http::response('<html></html>'),
            self::DETAIL => Http::response('upstream down', 503),
        ]);

        $result = $this->fetcher()->apply([$this->row()], ['200/pid.sus/2026/pn tgt' => 'tok'], self::LISTING);

        $this->assertNull($result['rows'][0]['parties_summary']);
        $this->assertSame(1, count($result['warnings']));
        $this->assertStringContainsString('200/Pid.Sus/2026/PN Tgt', $result['warnings'][0]);
    }

    public function test_refuses_a_redirect_that_leaves_the_provider_origin(): void
    {
        Http::fake([
            'https://sipp.test/list*' => Http::response('<html></html>'),
            self::DETAIL => Http::response('', 302, ['Location' => 'https://evil.example.com/steal']),
            // Served only to prove we never accept it.
            'https://evil.example.com/*' => Http::response('<table id="infoPerkara"><tr><td>Terdakwa</td><td>LEAKED</td></tr></table>'),
        ]);

        $result = $this->fetcher()->apply([$this->row()], ['200/pid.sus/2026/pn tgt' => 'tok'], self::LISTING);

        $this->assertNull($result['rows'][0]['parties_summary']);
        $this->assertStringContainsString('off-origin', $result['warnings'][0]);
        $this->assertNotSame('LEAKED', $result['rows'][0]['parties_summary']);
        Http::assertNotSent(fn ($request): bool => str_contains($request->url(), 'evil.example.com'));
    }

    public function test_resolves_a_root_relative_redirect_without_leaving_the_provider(): void
    {
        Http::fake([
            'https://sipp.test/list*' => Http::response('<html></html>'),
            self::DETAIL => Http::response('', 302, ['Location' => '/index.php/detil_jadwal_sidang']),
            self::RENDER => Http::response($this->detailHtml('Published defendant')),
        ]);

        $result = $this->fetcher()->apply([$this->row()], ['200/pid.sus/2026/pn tgt' => 'tok'], self::LISTING);

        $this->assertSame("Terdakwa:\nPublished defendant", $result['rows'][0]['parties_summary']);
        $this->assertSame([], $result['warnings']);
    }

    public function test_caps_the_number_of_hearings_fetched_per_run(): void
    {
        Http::fake([
            'https://sipp.test/list*' => Http::response('<html></html>'),
            self::DETAIL => Http::response('', 302, ['Location' => self::RENDER]),
            self::RENDER => Http::response($this->detailHtml('SAMSURI')),
        ]);

        $rows = [$this->row(), $this->row(), $this->row()];
        $result = $this->fetcher(2)->apply(
            $rows,
            ['200/pid.sus/2026/pn tgt' => 'tok'],
            self::LISTING,
        );

        $this->assertSame(2, $result['fetched']);
        $this->assertNull($result['rows'][2]['parties_summary']);
    }
}
