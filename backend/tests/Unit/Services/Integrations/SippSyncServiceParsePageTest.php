<?php

declare(strict_types=1);

namespace Tests\Unit\Services\Integrations;

use App\Services\Integrations\SippScheduleParseResult;
use App\Services\Integrations\SippSyncService;
use PHPUnit\Framework\TestCase;

/**
 * Bind SippSyncService::parsePage() to the captured fixtures from T0.
 *
 * The parser ONLY reports via {@see SippScheduleParseResult::$canReconcile};
 * orchestration (T2) is the actor that deactivates rows. These tests cover
 * the confidence gate (table + headers + date context + date-match invariant)
 * and the Data Tidak diTemukan empty-marker detection.
 */
class SippSyncServiceParsePageTest extends TestCase
{
    private const FIXTURE_BASE = __DIR__.'/../../../Fixtures/Sipp/';

    private string $recognizedWithRowsHtml;

    private string $recognizedEmptyHtml;

    protected function setUp(): void
    {
        parent::setUp();
        $this->recognizedWithRowsHtml = (string) file_get_contents(self::FIXTURE_BASE.'recognized-with-rows.html');
        $this->recognizedEmptyHtml = (string) file_get_contents(self::FIXTURE_BASE.'recognized-empty.html');
    }

    public function test_recognized_with_rows_fixture_yields_typed_result_with_all_rows_for_requested_date(): void
    {
        $service = new SippSyncService;
        $result = $service->parsePage(
            $this->recognizedWithRowsHtml,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            '2026-07-07',
        );

        $this->assertSame(SippScheduleParseResult::OUTCOME_RECOGNIZED_WITH_ROWS, $result->outcome);
        $this->assertTrue($result->canReconcile, 'canReconcile must be true for a confident, fully-dated fixture.');
        $this->assertSame([], $result->warnings);
        $this->assertCount(20, $result->rows, 'Fixture has 20 hearing rows.');
        $this->assertTrue($result->markers['table_found']);
        $this->assertEqualsCanonicalizing(
            ['Tanggal Sidang', 'Nomor Perkara', 'Ruangan', 'Agenda'],
            $result->markers['headers_found'],
        );
        $this->assertSame(20, $result->markers['row_count_raw'], 'raw row count is data rows after header/empty skip.');

        // Every row's hearing_date must equal the requested date (date-match invariant).
        foreach ($result->rows as $row) {
            $this->assertSame('2026-07-07', $row['hearing_date'], 'Date-match invariant violated.');
            $this->assertNotEmpty($row['case_number']);
            $this->assertNotEmpty($row['external_id']);
            $this->assertSame(40, strlen($row['external_id']), 'external_id is sha1 hash.');
            $this->assertTrue($row['is_active']);
        }
    }

    public function test_recognized_with_rows_external_id_uses_canonical_identity_tuple(): void
    {
        $service = new SippSyncService;
        $result = $service->parsePage(
            $this->recognizedWithRowsHtml,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            '2026-07-07',
        );

        $expectedFirst = sha1('105/Pid.B/2026/PN Tgt|2026-07-07||Pemeriksaan Terdakwa');

        $this->assertSame($expectedFirst, $result->rows[0]['external_id']);
    }

    public function test_html_rows_carry_no_parties_summary(): void
    {
        // The SIPP HTML table has no parties column (No | Tanggal Sidang |
        // Nomor Perkara | Sidang Keliling | Ruangan | Agenda | Detil). The
        // parser used to join every leftover cell, storing "1 | Kamis, 15 Okt.
        // 2026" — the row index and date — as the parties summary, which then
        // replaced real defendant data whenever the sync fell back to scraping.
        $service = new SippSyncService;
        $result = $service->parsePage(
            $this->recognizedWithRowsHtml,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            '2026-07-07',
        );

        $this->assertNotEmpty($result->rows);

        foreach ($result->rows as $row) {
            $this->assertNull($row['parties_summary'], 'The HTML table carries no parties column.');
        }
    }

    public function test_recognized_empty_fixture_yields_reconcilable_empty_result(): void
    {
        $service = new SippSyncService;
        $result = $service->parsePage(
            $this->recognizedEmptyHtml,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/11/07/2026',
            '2026-11-07',
        );

        $this->assertSame(SippScheduleParseResult::OUTCOME_RECOGNIZED_EMPTY, $result->outcome);
        $this->assertTrue(
            $result->canReconcile,
            'Empty-marker pages are confident authoritative zeros and must reconcile.',
        );
        $this->assertSame([], $result->rows, 'Empty pages must not leak through a malformed data row.');
        $this->assertTrue($result->markers['table_found']);
        $this->assertTrue($result->markers['empty_marker']);
        $this->assertEqualsCanonicalizing(
            ['Tanggal Sidang', 'Nomor Perkara', 'Ruangan', 'Agenda'],
            $result->markers['headers_found'],
        );
    }

    public function test_recognized_empty_does_not_require_date_cell_in_page(): void
    {
        // The empty fixture does NOT carry a "11 Jul. 2026" cell — the marker is enough.
        $service = new SippSyncService;
        $result = $service->parsePage(
            $this->recognizedEmptyHtml,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/11/07/2026',
            '2026-11-07',
        );

        $this->assertTrue($result->isRecognizedEmpty());
        $this->assertNotContains(
            'Requested date 2026-11-07 not referenced in schedule table.',
            $result->warnings,
        );
    }

    public function test_mutated_html_without_table_perkara_all_is_unrecognized(): void
    {
        // Strip the canonical table id to simulate an upstream page-shape change.
        $mutated = str_replace(
            '<table id="tablePerkaraAll">',
            '<table id="someOtherTable">',
            $this->recognizedWithRowsHtml
        );

        $service = new SippSyncService;
        $result = $service->parsePage(
            $mutated,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            '2026-07-07',
        );

        $this->assertSame(SippScheduleParseResult::OUTCOME_UNRECOGNIZED, $result->outcome);
        $this->assertFalse($result->canReconcile, 'Without the canonical table, parser must not reconcile.');
        $this->assertSame([], $result->rows);
        $this->assertContains(
            'Expected schedule table #tablePerkaraAll not found.',
            $result->warnings,
        );
    }

    public function test_mutated_html_missing_required_headers_is_unrecognized(): void
    {
        // Drop one required header label to simulate a partial page-shape change.
        $mutated = str_replace('<td onclick="sorting(4)">Ruangan</td>', '<td>Ruang Sidang</td>', $this->recognizedWithRowsHtml);

        $service = new SippSyncService;
        $result = $service->parsePage(
            $mutated,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            '2026-07-07',
        );

        $this->assertSame(SippScheduleParseResult::OUTCOME_UNRECOGNIZED, $result->outcome);
        $this->assertFalse($result->canReconcile);
        $this->assertContains(
            'Missing expected headers: Ruangan.',
            $result->warnings,
        );
    }

    public function test_empty_html_body_is_unrecognized(): void
    {
        $service = new SippSyncService;
        $result = $service->parsePage('', 'https://1.1.1.1', '2026-07-07');

        $this->assertSame(SippScheduleParseResult::OUTCOME_UNRECOGNIZED, $result->outcome);
        $this->assertFalse($result->canReconcile);
        $this->assertSame([], $result->rows);
        $this->assertContains('Empty HTML body.', $result->warnings);
    }

    public function test_mixed_wrong_date_rows_make_attempt_non_reconcilable(): void
    {
        // Inject one row whose date string is a different day to simulate a
        // partially-dated table — the nullable-date rule must refuse to reconcile.
        $wrongRow = '<tr><td>99</td><td align="center">Rabu, 08 Jul. 2026</td>'
            .'<td>999/Pid.B/2026/PN Tgt</td><td>TIDAK</td><td>Test Room</td>'
            .'<td>Wrong-date agenda</td>'
            .'<td align="center">[<a id="detilJadwalSidang" href="#" onClick="detilSidang(\'REDACTED_FIXTURE\')" >Detil</a>]</td></tr>';

        $mutated = preg_replace(
            '/(<tr><td>20<\/td>.*?<\/tr>)/',
            '$1'.$wrongRow,
            $this->recognizedWithRowsHtml,
            1
        );

        $service = new SippSyncService;
        $result = $service->parsePage(
            $mutated,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            '2026-07-07',
        );

        $this->assertSame(SippScheduleParseResult::OUTCOME_UNRECOGNIZED, $result->outcome);
        $this->assertFalse($result->canReconcile);
        $this->assertSame([], $result->rows, 'No rows upserted when any row fails the date-match invariant.');
        $this->assertNotEmpty($result->markers['date_violations'] ?? []);
        $this->assertSame('999/Pid.B/2026/PN Tgt', $result->markers['date_violations'][0]['case_number']);
    }

    public function test_nullable_date_row_poisons_whole_date_attempt(): void
    {
        // Inject a row whose hearing_date CANNOT be parsed (date cell missing/unrecognized),
        // so extractDate returns null. Nullable-date rule: the whole date attempt is non-reconcilable.
        $nullRow = '<tr><td>50</td><td>51/Pid.B/2026/PN Tgt</td><td>no-date</td></tr>';

        $base = str_replace(
            '<tbody>',
            '<tbody>'.$nullRow,
            $this->recognizedWithRowsHtml
        );

        $service = new SippSyncService;
        $result = $service->parsePage(
            $base,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            '2026-07-07',
        );

        $this->assertFalse($result->canReconcile, 'One null-date row must poison the whole date attempt.');
        $this->assertSame([], $result->rows, 'No rows upserted when the date attempt is non-reconcilable.');
        $this->assertNotEmpty($result->markers['date_violations'] ?? []);
        $this->assertNull($result->markers['date_violations'][0]['hearing_date']);
        $this->assertSame('51/Pid.B/2026/PN Tgt', $result->markers['date_violations'][0]['case_number']);
    }

    public function test_empty_marker_text_detection_tolerates_internal_capital_t(): void
    {
        $service = new SippSyncService;
        // Reorder the empty marker to lowercase "tidak" + dotted "di.Ntemukan" to
        // stress that the detection is case-insensitive and tolerates the
        // idiosyncratic casing SIPP ships in the wild ("diTemukan").
        $html = str_replace(
            'Data Tidak diTemukan',
            'Data TIDAK ditemuKan',
            $this->recognizedEmptyHtml
        );

        $result = $service->parsePage(
            $html,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/11/07/2026',
            '2026-11-07',
        );

        $this->assertTrue($result->isRecognizedEmpty());
        $this->assertTrue($result->canReconcile);
    }

    public function test_recognized_with_rows_without_requested_date_still_reconciles(): void
    {
        // When no requested date is provided (legacy/manual fetch path), the parser
        // should still reconcile a clean, fully-populated fixture — it just can't
        // enforce the date-match invariant.
        $service = new SippSyncService;
        $result = $service->parsePage(
            $this->recognizedWithRowsHtml,
            'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/07/07/2026',
            null,
        );

        $this->assertSame(SippScheduleParseResult::OUTCOME_RECOGNIZED_WITH_ROWS, $result->outcome);
        $this->assertTrue($result->canReconcile);
        $this->assertCount(20, $result->rows);
    }

    /**
     * Smoke-check the three outcome predicates exposed on the DTO.
     */
    public function test_outcome_predicates_are_consistent_with_outcome_string(): void
    {
        $service = new SippSyncService;
        $withRows = $service->parsePage($this->recognizedWithRowsHtml, 'https://1.1.1.1', '2026-07-07');
        $empty = $service->parsePage($this->recognizedEmptyHtml, 'https://1.1.1.1', '2026-11-07');
        $mutated = $service->parsePage(
            str_replace('tablePerkaraAll', 'otherTable', $this->recognizedWithRowsHtml),
            'https://1.1.1.1',
            '2026-07-07',
        );

        $this->assertTrue($withRows->isRecognizedWithRows());
        $this->assertFalse($withRows->isRecognizedEmpty());
        $this->assertFalse($withRows->isUnrecognized());

        $this->assertTrue($empty->isRecognizedEmpty());
        $this->assertFalse($empty->isRecognizedWithRows());
        $this->assertFalse($empty->isUnrecognized());

        $this->assertTrue($mutated->isUnrecognized());
        $this->assertFalse($mutated->isRecognizedWithRows());
        $this->assertFalse($mutated->isRecognizedEmpty());
    }
}
