<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\User;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Fail-closed guards for the HTML fallback.
 *
 * The SIPP HTML page is paginated: the table only carries the first page, while
 * the page advertises the real total (`Total : N Perkara` and the pagination
 * JS `var totalPage = 'N'`). Reconciling a first page as if it were complete
 * deletes every hearing on page two and beyond, so a page whose declared total
 * exceeds the parsed row count (or an empty marker that contradicts either the
 * parsed rows or the declared total) must be non-reconcilable.
 */
class SippHtmlReconciliationGuardTest extends TestCase
{
    use RefreshDatabase;

    private const DATE = '2026-10-15';

    private const BASE_URL = 'https://1.1.1.1/sipp-base/list_jadwal_sidang';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::create(2026, 10, 15, 8, 0, 0));
        Cache::flush();

        Setting::query()->updateOrCreate(
            ['key' => 'sipp_schedule_url'],
            ['group' => 'integrations', 'value' => self::BASE_URL, 'is_public' => true],
        );
        // No API key configured: the HTML scrape is the primary source here.
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => '', 'is_public' => false],
        );
    }

    private function seedStaleRow(string $caseNumber = '999/Pdt.G/2026/PN.Tgt'): SippSchedule
    {
        return SippSchedule::query()->create([
            'external_id' => sha1(trim($caseNumber).'|'.self::DATE),
            'hearing_date' => self::DATE,
            'hearing_time' => '08:00',
            'case_number' => $caseNumber,
            'agenda' => 'Baris lama',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => true,
        ]);
    }

    private function fakeHtml(string $html): void
    {
        Http::fake(['1.1.1.1/sipp-base/*' => Http::response($html)]);
    }

    /**
     * @param  list<string>  $caseNumbers
     * @param  list<list<string>>  $malformedRows
     */
    private function html(
        array $caseNumbers,
        ?int $declaredTotal = null,
        ?int $totalPage = null,
        bool $emptyMarker = false,
        array $malformedRows = [],
    ): string {
        [$year, $month, $day] = explode('-', self::DATE);
        $indo = $this->indoDate($day, $month, $year);

        $totalDiv = $declaredTotal !== null
            ? '<div class="total_perkara">Pembaharuan Data : '.$indo.' 13:01:33 WITA , Total : '.$declaredTotal.' Perkara</div>'
            : '';

        $totalJs = $totalPage !== null
            ? "<script>var totalPage = '{$totalPage}'; items: totalPage, itemsOnPage: ".count($caseNumbers).';</script>'
            : '';

        $rows = '';
        $index = 1;

        foreach ($caseNumbers as $caseNumber) {
            $rows .= "<tr><td>{$index}</td><td>{$indo}</td><td>{$caseNumber}</td><td>TIDAK</td><td>Koesoemah Atmadja</td><td>Agenda {$index}</td><td>[Detil]</td></tr>";
            $index++;
        }

        foreach ($malformedRows as $cells) {
            $rows .= '<tr><td>'.implode('</td><td>', $cells).'</td></tr>';
        }

        if ($emptyMarker) {
            $rows .= '<tr><td colspan="7" align="center">Data Tidak diTemukan</td></tr>';
        }

        return <<<HTML
        <html><body>
        {$totalDiv}
        <table id="tablePerkaraAll"><tbody>
            <tr>
                <td>No</td><td>Tanggal Sidang</td><td>Nomor Perkara</td>
                <td>Sidang Keliling</td><td>Ruangan</td><td>Agenda</td><td>Detil</td>
            </tr>
            {$rows}
        </tbody></table>
        {$totalJs}
        <div id="pageTitle"><b>JADWAL SIDANG - {$indo}</b></div>
        </body></html>
        HTML;
    }

    private function indoDate(string $day, string $month, string $year): string
    {
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

        return $day.' '.($months[(int) $month - 1] ?? 'Jan').'. '.$year;
    }

    public function test_a_declared_total_larger_than_the_parsed_rows_is_not_reconcilable(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html(
            ['105/Pid.B/2026/PN.Tgt', '11/Pdt.G/2026/PN.Tgt'],
            declaredTotal: 20,
            totalPage: 20,
        ));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertNotSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(0, $summary->rowsUpserted, 'A partial first page must not be written.');
        $this->assertSame(0, $summary->rowsDeactivated, 'A partial first page must not delete anything.');
        $this->assertSame(
            1,
            SippSchedule::query()->count(),
            'Rows missing from the first page may live on page two; deletion would lose them.',
        );
        $this->assertTrue($stale->fresh()->is_active);
    }

    public function test_a_pagination_total_larger_than_the_parsed_rows_is_not_reconcilable(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html(
            ['105/Pid.B/2026/PN.Tgt'],
            totalPage: 20,
        ));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertNotSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(0, $summary->rowsDeactivated);
        $this->assertTrue($stale->fresh()->is_active);
    }

    public function test_data_rows_without_any_advertised_total_cannot_authorize_deletion(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html(['105/Pid.B/2026/PN.Tgt']));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_FAILED, $summary->status);
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(0, $summary->rowsDeactivated);
        $this->assertTrue($stale->fresh()->is_active);
    }

    public function test_a_declared_total_equal_to_the_parsed_rows_still_reconciles(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html(
            ['105/Pid.B/2026/PN.Tgt', '11/Pdt.G/2026/PN.Tgt'],
            declaredTotal: 2,
            totalPage: 2,
        ));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(2, $summary->rowsUpserted);
        $this->assertSame(1, $summary->rowsDeactivated);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $stale->getKey()]);
        $this->assertSame(2, SippSchedule::query()->count());
    }

    public function test_data_rows_with_a_contradictory_empty_marker_are_not_reconciled(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html(
            ['105/Pid.B/2026/PN.Tgt', '11/Pdt.G/2026/PN.Tgt'],
            declaredTotal: 2,
            emptyMarker: true,
        ));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertNotSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(0, $summary->rowsDeactivated);
        $this->assertSame(1, SippSchedule::query()->count());
        $this->assertTrue($stale->fresh()->is_active);
    }

    public function test_an_empty_marker_with_a_contradictory_declared_total_is_not_reconcilable(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html(
            [],
            declaredTotal: 20,
            emptyMarker: true,
        ));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertNotSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(0, $summary->rowsDeactivated);
        $this->assertTrue($stale->fresh()->is_active, 'An empty marker that contradicts the page total cannot authorize deletion.');
    }

    public function test_malformed_data_rows_are_not_reconciled(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html(
            [],
            malformedRows: [
                ['1', '15 Okt. 2026', 'Catatan', 'TIDAK', 'Ruang 1', 'Bukan nomor perkara', '[Detil]'],
                ['2', '15 Okt. 2026', '', 'TIDAK', 'Ruang 1', 'Baris rusak', '[Detil]'],
            ],
        ));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertNotSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(0, $summary->rowsDeactivated);
        $this->assertSame(1, SippSchedule::query()->count());
        $this->assertTrue($stale->fresh()->is_active);
    }

    public function test_an_empty_marker_with_a_matching_zero_total_deletes_the_date(): void
    {
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html([], declaredTotal: 0, emptyMarker: true));

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(1, $summary->rowsDeactivated);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $stale->getKey()]);
    }

    public function test_admin_sync_endpoint_reports_hard_deletions_as_deactivated_count(): void
    {
        // Wire compatibility: `deactivated_count` keeps its name but now counts
        // hard-deleted rows.
        $stale = $this->seedStaleRow();
        $this->fakeHtml($this->html([], declaredTotal: 0, emptyMarker: true));

        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->postJson('/api/v1/admin/sipp-schedules/sync', ['date' => self::DATE])
            ->assertOk()
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('deactivated_count', 1);

        $this->assertDatabaseMissing('sipp_schedules', ['id' => $stale->getKey()]);
    }
}
