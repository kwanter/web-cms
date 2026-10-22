<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\SippSchedule;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The SIPP JSON API is only trusted when the whole response is well formed:
 * a `data` list, every row dated for the requested day, and pagination
 * metadata that the client can actually complete within its page cap.
 * Anything else must throw so the caller falls back to HTML scraping — the
 * API must never be treated as "authoritative empty" and wipe a date.
 */
class SippApiFetchValidationTest extends TestCase
{
    use RefreshDatabase;

    private const DATE = '2026-10-15';

    private const OTHER_DATE = '2026-10-16';

    private const API_URL = 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang';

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
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_url'],
            ['group' => 'integrations', 'value' => self::API_URL, 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'sipp_test_key', 'is_public' => false],
        );
    }

    private function apiItem(string $caseNumber, string $date = self::DATE): array
    {
        return [
            'no_perkara' => $caseNumber,
            'tanggal' => $date,
            'jam_mulai' => '09:00:00',
            'agenda' => 'Sidang '.$caseNumber,
            'ruangan' => 'Ruang 1',
            'pihak_dipublikasikan' => false,
        ];
    }

    private function seedRow(string $caseNumber = '999/Pdt.G/2026/PN.Tgt', string $date = self::DATE): SippSchedule
    {
        return SippSchedule::query()->create([
            'external_id' => sha1(trim($caseNumber).'|'.$date),
            'hearing_date' => $date,
            'hearing_time' => '08:00',
            'case_number' => $caseNumber,
            'agenda' => 'Baris lama',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => true,
        ]);
    }

    /**
     * Fake the API with $payload and make the HTML fallback fail hard.
     */
    private function fakeApiAndBrokenHtml(array $payload): void
    {
        Http::fake([
            '1.1.1.1/sipp-api/*' => Http::response($payload),
            '1.1.1.1/sipp-base/*' => Http::response('', 500),
        ]);
    }

    /**
     * @return array<string, array{0: array<string, mixed>}>
     */
    public static function malformedApiPayloadProvider(): array
    {
        $item = [
            'no_perkara' => '11/Pdt/2026/PN.Tgt',
            'tanggal' => self::DATE,
            'jam_mulai' => '09:00:00',
            'agenda' => 'Sidang',
            'ruangan' => 'Ruang 1',
        ];

        return [
            'data key missing' => [[
                'status' => true,
                'meta' => ['total_pages' => 1],
            ]],
            'data is not an array' => [[
                'status' => true,
                'data' => 'bukan-array',
                'meta' => ['total_pages' => 1],
            ]],
            'total_pages missing' => [[
                'status' => true,
                'data' => [$item],
            ]],
            'total_pages not numeric' => [[
                'status' => true,
                'data' => [$item],
                'meta' => ['total_pages' => 'banyak'],
            ]],
            'pagination cap exceeded' => [[
                'status' => true,
                'data' => [$item],
                'meta' => ['total_pages' => 11],
            ]],
            'row dated for another day' => [[
                'status' => true,
                'data' => [array_merge($item, ['tanggal' => self::OTHER_DATE])],
                'meta' => ['total_pages' => 1],
            ]],
            'row with a malformed date' => [[
                'status' => true,
                'data' => [array_merge($item, ['tanggal' => '15/10/2026'])],
                'meta' => ['total_pages' => 1],
            ]],
            'missing total count cannot prove an empty day' => [[
                'status' => true,
                'data' => [],
                'meta' => ['total_pages' => 1, 'page' => 1, 'per_page' => 50],
            ]],
            'missing page number cannot prove pagination' => [[
                'status' => true,
                'data' => [$item],
                'meta' => ['total' => 1, 'total_pages' => 1, 'per_page' => 50],
            ]],
            'zero pages with nonempty rows' => [[
                'status' => true,
                'data' => [$item],
                'meta' => ['total' => 1, 'total_pages' => 0, 'page' => 1, 'per_page' => 50],
            ]],
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    #[DataProvider('malformedApiPayloadProvider')]
    public function test_malformed_api_payload_is_rejected_and_never_wipes_the_date(array $payload): void
    {
        $existing = $this->seedRow();
        $this->fakeApiAndBrokenHtml($payload);

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_FAILED, $summary->status, 'A rejected API page plus a failed fallback is a failed date.');
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(0, $summary->rowsDeactivated);

        $row = $existing->fresh();
        $this->assertNotNull($row, 'Rows for the date must survive a rejected API fetch with a failed fallback.');
        $this->assertTrue($row->is_active);
        $this->assertSame(1, SippSchedule::query()->count());
    }

    public function test_a_complete_api_page_reconciles_without_using_the_fallback(): void
    {
        $stale = $this->seedRow();
        $this->fakeApiAndBrokenHtml([
            'status' => true,
            'data' => [$this->apiItem('11/Pdt/2026/PN.Tgt')],
            'meta' => ['total' => 1, 'total_pages' => 1, 'page' => 1, 'per_page' => 50],
        ]);

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(1, $summary->rowsUpserted);
        $this->assertSame(1, $summary->rowsDeactivated);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $stale->getKey()]);
        $this->assertDatabaseHas('sipp_schedules', [
            'case_number' => '11/Pdt/2026/PN.Tgt',
            'external_id' => sha1('11/Pdt/2026/PN.Tgt|'.self::DATE),
            'is_active' => true,
        ]);
    }

    public function test_the_real_api_zero_page_empty_snapshot_deletes_only_the_requested_date(): void
    {
        $stale = $this->seedRow();
        $other = $this->seedRow(date: self::OTHER_DATE);
        $this->fakeApiAndBrokenHtml([
            'status' => true,
            'data' => [],
            'meta' => ['total' => 0, 'total_pages' => 0, 'page' => 1, 'per_page' => 50],
        ]);

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(1, $summary->rowsDeactivated);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $stale->id]);
        $this->assertDatabaseHas('sipp_schedules', ['id' => $other->id]);
    }

    public function test_two_api_pages_within_the_cap_are_traversed_and_reconciled(): void
    {
        Http::fake(function (Request $request) {
            if (str_contains($request->url(), '/sipp-api/')) {
                $page = (string) ($request['page'] ?? '1');

                return Http::response([
                    'status' => true,
                    'data' => [$this->apiItem($page === '1' ? '11/Pdt/2026/PN.Tgt' : '22/Pid/2026/PN.Tgt')],
                    'meta' => ['total' => 2, 'total_pages' => 2, 'page' => (int) $page, 'per_page' => 50],
                ]);
            }

            return Http::response('', 500);
        });

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame(2, $summary->rowsUpserted);
        $this->assertSame(2, SippSchedule::query()->count());
        Http::assertSent(fn (Request $request): bool => str_contains($request->url(), '/sipp-api/') && $request['page'] === 2);
    }

    public function test_a_complete_html_fallback_may_still_reconcile_after_an_api_rejection(): void
    {
        $stale = $this->seedRow('999/Pdt.G/2026/PN.Tgt', self::DATE);

        Http::fake([
            '1.1.1.1/sipp-api/*' => Http::response([
                'status' => true,
                'meta' => ['total_pages' => 1],
            ]),
            '1.1.1.1/sipp-base/*' => Http::response($this->recognizedWithRowsHtml(self::DATE)),
        ]);

        $summary = app(SippSyncService::class)->syncDate(self::DATE);

        $this->assertSame(SippSyncService::STATUS_SUCCESS, $summary->status, 'A complete fallback page is still reconcilable.');
        $this->assertSame(2, $summary->rowsUpserted);
        $this->assertSame(1, $summary->rowsDeactivated);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $stale->getKey()]);
    }

    private function recognizedWithRowsHtml(string $date): string
    {
        [$year, $month, $day] = explode('-', $date);
        $indo = $this->indoDate($day, $month, $year);

        return <<<HTML
        <html><body>
        <table id="tablePerkaraAll"><tbody>
            <tr>
                <td>No</td><td>Tanggal Sidang</td><td>Nomor Perkara</td>
                <td>Sidang Keliling</td><td>Ruangan</td><td>Agenda</td><td>Detil</td>
            </tr>
            <tr><td>1</td><td>{$indo}</td><td>105/Pid.B/{$year}/PN.Tgt</td><td>TIDAK</td><td>Koesoemah Atmadja</td><td>Pemeriksaan Terdakwa</td><td>[Detil]</td></tr>
            <tr><td>2</td><td>{$indo}</td><td>11/Pdt.G/{$year}/PN.Tgt</td><td>TIDAK</td><td>Koesoemah Atmadja</td><td>Mediasi</td><td>[Detil]</td></tr>
        </tbody></table>
        <div class="total_perkara">, Total : 2 Perkara</div>
        <div id="pageTitle"><b>JADWAL SIDANG - {$indo}</b></div>
        </body></html>
        HTML;
    }

    private function indoDate(string $day, string $month, string $year): string
    {
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

        return $day.' '.($months[(int) $month - 1] ?? 'Jan').'. '.$year;
    }
}
