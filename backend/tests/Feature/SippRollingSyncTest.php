<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\IntegrationRunStatus;
use App\Models\IntegrationRun;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SippRollingSyncTest extends TestCase
{
    use RefreshDatabase;

    private const SIPP_BASE = 'https://1.1.1.1/list_jadwal_sidang';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->startOfDay());

        Setting::query()->create([
            'group' => 'integrations',
            'key' => 'sipp_schedule_url',
            'value' => self::SIPP_BASE,
            'is_public' => true,
        ]);

        Cache::flush();
    }

    public function test_rolling_window_requests_exactly_today_through_today_plus_14d(): void
    {
        $today = now()->format('Y-m-d');
        $requested = [];

        Http::fake(function (Request $request) use (&$requested) {
            $requested[] = $request->url();

            return Http::response($this->recognizedEmptyHtmlForDate($today));
        });

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame([$today], array_slice($summary->requestedDates, 0, 1));
        $this->assertCount(15, $summary->requestedDates);
        $this->assertSame(
            now()->addDays(14)->format('Y-m-d'),
            $summary->requestedDates[14],
        );

        // Exactly 15 unique date URLs hit, all under the configured host.
        $uniqueUrls = array_values(array_unique($requested));
        $this->assertCount(15, $uniqueUrls);
        foreach ($uniqueUrls as $url) {
            $this->assertStringStartsWith('https://1.1.1.1/list_jadwal_sidang/search/1/', $url);
        }
    }

    public function test_failed_fetch_leaves_existing_rows_for_that_date_intact(): void
    {
        $today = now()->format('Y-m-d');
        SippSchedule::query()->create([
            'external_id' => sha1('pre-existing|'.$today),
            'hearing_date' => $today,
            'case_number' => '999/Pdt.G/2026/PN.Tgt',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => true,
        ]);

        Http::fake([
            $this->searchUrl($today) => Http::response('', 500),
            '1.1.1.1/*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame('partial', $summary->status);
        $this->assertDatabaseHas('sipp_schedules', [
            'case_number' => '999/Pdt.G/2026/PN.Tgt',
            'is_active' => true,
        ]);

        $failedDates = array_column($summary->failedDates, 'date');
        $this->assertContains($today, $failedDates);
    }

    public function test_unrecognized_html_does_not_deactivate_or_upsert(): void
    {
        $today = now()->format('Y-m-d');
        SippSchedule::query()->create([
            'external_id' => sha1('seeded|'.$today),
            'hearing_date' => $today,
            'case_number' => '777/Pdt.G/2026/PN.Tgt',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => true,
        ]);

        Http::fake(fn () => Http::response('<html><body><p>totally unrelated html</p></body></html>'));

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame('failed', $summary->status);
        $this->assertSame(0, $summary->rowsUpserted);
        $this->assertSame(0, $summary->rowsDeactivated);
        $this->assertDatabaseHas('sipp_schedules', [
            'case_number' => '777/Pdt.G/2026/PN.Tgt',
            'is_active' => true,
        ]);
    }

    public function test_recognized_empty_hard_deletes_only_that_date(): void
    {
        $today = now()->format('Y-m-d');

        $stale = SippSchedule::query()->create([
            'external_id' => sha1("today-stale|{$today}"),
            'hearing_date' => $today,
            'case_number' => '111/Pdt.G/2026/PN.Tgt',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => true,
        ]);

        // All other dates also empty: their deactivations stay 0 (no seeded rows there),
        // and they do not touch today's row.
        Http::fake([
            $this->searchUrl($today) => Http::response($this->recognizedEmptyHtmlForDate($today)),
            '1.1.1.1/*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame(1, $summary->rowsDeactivated);
        $this->assertNull(
            SippSchedule::query()->find($stale->getKey()),
            'A missing hearing is hard deleted, not soft-deactivated.',
        );
    }

    public function test_rolling_failure_does_not_clear_other_dates_rows(): void
    {
        $today = now()->format('Y-m-d');
        $tomorrow = now()->addDay()->format('Y-m-d');

        SippSchedule::query()->create([
            'external_id' => sha1("today-stale|{$today}"),
            'hearing_date' => $today,
            'case_number' => '111/Pdt.G/2026/PN.Tgt',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => true,
        ]);
        $tomorrowRow = SippSchedule::query()->create([
            'external_id' => sha1("tomorrow-row|{$tomorrow}"),
            'hearing_date' => $tomorrow,
            'case_number' => '222/Pdt.G/2026/PN.Tgt',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => true,
        ]);

        Http::fake([
            $this->searchUrl($today) => Http::response('', 500),
            '1.1.1.1/*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame('partial', $summary->status);
        // Today failed → its stale row untouched (no cascade). Other dates returned
        // empty and correctly deleted their own missing rows.
        $this->assertSame(1, $summary->rowsDeactivated);
        $this->assertDatabaseHas('sipp_schedules', [
            'case_number' => '111/Pdt.G/2026/PN.Tgt',
            'is_active' => true,
        ]);
        $this->assertDatabaseMissing('sipp_schedules', ['id' => $tomorrowRow->getKey()]);
    }

    public function test_wrong_date_response_is_non_reconcilable(): void
    {
        $today = now()->format('Y-m-d');
        $tomorrow = now()->addDay()->format('Y-m-d');

        Http::fake(function (Request $request) use ($today, $tomorrow) {
            // SIPP returns rows but they reference a different date than requested.
            if (str_contains($request->url(), $this->searchUrl($today))) {
                return Http::response($this->recognizedWithRowsHtmlForDate($tomorrow));
            }

            return Http::response($this->recognizedEmptyHtmlForDate($today));
        });

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $failedDates = array_column($summary->failedDates, 'date');
        $this->assertContains($today, $failedDates);
        $this->assertSame(0, SippSchedule::query()->count());
    }

    public function test_public_read_excludes_active_rows_outside_window(): void
    {
        $today = now()->format('Y-m-d');
        $far = now()->addDays(60)->format('Y-m-d');

        SippSchedule::query()->insert([
            [
                'external_id' => sha1("inside|{$today}"),
                'hearing_date' => $today,
                'case_number' => '1/Pdt.G/2026/PN.Tgt',
                'source_url' => 'https://1.1.1.1/seeded',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'external_id' => sha1("outside|{$far}"),
                'hearing_date' => $far,
                'case_number' => '2/Pdt.G/2026/PN.Tgt',
                'source_url' => 'https://1.1.1.1/seeded',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'external_id' => sha1('past|yesterday'),
                'hearing_date' => now()->subDay()->format('Y-m-d'),
                'case_number' => '3/Pdt.G/2026/PN.Tgt',
                'source_url' => 'https://1.1.1.1/seeded',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        $visible = SippSchedule::public()->get();

        $this->assertCount(1, $visible);
        $this->assertSame('1/Pdt.G/2026/PN.Tgt', $visible->first()->case_number);
    }

    public function test_manual_past_date_sync_persists_but_stays_non_public(): void
    {
        $pastDate = now()->subDays(30)->format('Y-m-d');

        Http::fake([
            $this->searchUrl($pastDate) => Http::response($this->recognizedWithRowsHtmlForDate($pastDate)),
        ]);

        $summary = app(SippSyncService::class)->syncDate($pastDate);

        $this->assertSame('success', $summary->status);
        $this->assertGreaterThan(0, SippSchedule::query()->whereDate('hearing_date', $pastDate)->count());

        // Persisted for admin but outside the public rolling window.
        $this->assertCount(0, SippSchedule::public()->get());
    }

    public function test_lock_with_a_fresh_running_run_still_blocks(): void
    {
        $today = now()->format('Y-m-d');

        // Pre-acquire the lock to simulate an in-flight sync whose run row is
        // fresh — this is a genuinely live sync, so the second entrance must
        // still be refused.
        $held = Cache::lock('sipp-sync', 900)->get();
        $this->assertTrue($held);

        IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(5),
        ]);

        $runsBefore = IntegrationRun::query()->where('integration_name', 'sipp')->count();

        Http::fake(fn () => Http::response($this->recognizedEmptyHtmlForDate($today)));

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertFalse($summary->lock['acquired']);
        $this->assertNotNull($summary->activeRunId);
        $this->assertNull($summary->runId);
        $runsAfter = IntegrationRun::query()->where('integration_name', 'sipp')->count();
        $this->assertSame($runsBefore, $runsAfter, 'Locked entrance must not write an IntegrationRun row.');
    }

    public function test_orphaned_lock_is_broken_and_the_sync_proceeds(): void
    {
        $today = now()->format('Y-m-d');

        // Simulate a dead process: the lock is held but no run row exists —
        // exactly the state a deploy/restart mid-sync leaves behind. The
        // orphaned lock must be broken, not honored for its whole TTL.
        $held = Cache::lock('sipp-sync', 900)->get();
        $this->assertTrue($held);

        Http::fake(fn () => Http::response($this->recognizedEmptyHtmlForDate($today)));

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertTrue($summary->lock['acquired']);
        $this->assertSame('success', $summary->status);
    }

    public function test_stale_running_run_is_swept_and_the_sync_proceeds(): void
    {
        $today = now()->format('Y-m-d');

        $held = Cache::lock('sipp-sync', 900)->get();
        $this->assertTrue($held);

        $zombie = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);

        Http::fake(fn () => Http::response($this->recognizedEmptyHtmlForDate($today)));

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertTrue($summary->lock['acquired']);
        $this->assertSame('success', $summary->status);
        $zombie->refresh();
        $this->assertSame(IntegrationRunStatus::Failed, $zombie->status);
        $this->assertStringContainsString('auto-finalized', (string) $zombie->error_message);
    }

    public function test_terminal_runs_invalidate_homepage_payload_cache(): void
    {
        $today = now()->format('Y-m-d');

        Cache::put('homepage:payload', ['stale' => true], now()->addHour());
        $this->assertTrue(Cache::has('homepage:payload'));

        Http::fake(fn () => Http::response($this->recognizedEmptyHtmlForDate($today)));

        app(SippSyncService::class)->syncRollingWindow();

        $this->assertFalse(Cache::has('homepage:payload'), 'Terminal run must clear homepage:payload.');
    }

    public function test_locked_run_still_invalidates_homepage_payload_cache(): void
    {
        Cache::put('homepage:payload', ['stale' => true], now()->addHour());
        Cache::lock('sipp-sync', 900)->get();

        $today = now()->format('Y-m-d');
        Http::fake(fn () => Http::response($this->recognizedEmptyHtmlForDate($today)));

        app(SippSyncService::class)->syncRollingWindow();

        $this->assertFalse(Cache::has('homepage:payload'), 'Locked/skipped run must still fire cache invalidation hook.');
    }

    public function test_aggregate_run_meta_carries_requested_successful_failed_dates(): void
    {
        $today = now()->format('Y-m-d');
        $tomorrow = now()->addDay()->format('Y-m-d');

        Http::fake(function (Request $request) use ($today, $tomorrow) {
            if (str_contains($request->url(), $this->searchUrl($today))) {
                return Http::response($this->recognizedWithRowsHtmlForDate($today));
            }
            if (str_contains($request->url(), $this->searchUrl($tomorrow))) {
                return Http::response('', 500);
            }

            return Http::response($this->recognizedEmptyHtmlForDate($today));
        });

        app(SippSyncService::class)->syncRollingWindow();

        $run = IntegrationRun::query()
            ->where('integration_name', 'sipp')
            ->latest('id')
            ->first();

        $this->assertNotNull($run);
        $this->assertSame(IntegrationRunStatus::Partial, $run->status);
        $this->assertNotNull($run->meta_json);
        $this->assertContains($today, $run->meta_json['successful_dates'] ?? []);
        $this->assertCount(15, $run->meta_json['requested_dates'] ?? []);
    }

    public function test_sync_date_with_invalid_format_throws(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        app(SippSyncService::class)->syncDate('07/07/2026');
    }

    public function test_fetch_failure_message_carries_a_host_diagnostic_suffix(): void
    {
        // A real, DNS-resolvable host: the SSRF guard must pass, the fake HTTP
        // layer then refuses the connection, and the diagnostic suffix names
        // the resolved address.
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_schedule_url'],
            [
                'group' => 'integrations',
                'value' => 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang',
                'is_public' => true,
            ],
        );

        Http::fake(fn () => throw new ConnectionException(
            'cURL error 7: Failed to connect — Connection refused'
        ));

        app(SippSyncService::class)->syncRollingWindow();

        $run = IntegrationRun::query()
            ->where('integration_name', 'sipp')
            ->latest('id')
            ->first();

        $this->assertNotNull($run);
        $failed = $run->meta_json['failed_dates'] ?? [];
        $this->assertNotEmpty($failed);

        // The diagnostic suffix is environment-agnostic on purpose: from the
        // office LAN the host resolves to a private address (guard rejects
        // before any HTTP), from public hosting it resolves to the published
        // IP and the connection itself is refused. Either way the message
        // names the resolution so the dashboard shows the real cause.
        $this->assertStringContainsString(
            '[sipp.pn-tanahgrogot.go.id resolves to ',
            (string) $failed[0]['message'],
        );
    }

    public function test_throwable_mid_rolling_sync_finalizes_run_as_failed_and_clears_cache(): void
    {
        $today = now()->format('Y-m-d');
        Http::fake(fn () => Http::response($this->recognizedEmptyHtmlForDate($today)));

        Cache::put('homepage:payload', ['stale' => true], now()->addHour());

        // Service subclass that throws mid-loop on the SECOND date, bypassing
        // syncOneDate's own try/catch (which only catches per-date HTTP failures).
        $service = new class extends SippSyncService
        {
            private int $calls = 0;

            protected function syncOneDate(string $baseUrl, string $date): array
            {
                $this->calls++;
                if ($this->calls === 2) {
                    throw new \RuntimeException('boom mid-loop');
                }

                return parent::syncOneDate($baseUrl, $date);
            }
        };

        try {
            $service->syncRollingWindow();
            $this->fail('Expected the rolling sync to rethrow the mid-loop exception.');
        } catch (\RuntimeException $e) {
            $this->assertSame('boom mid-loop', $e->getMessage());
        }

        $run = IntegrationRun::query()
            ->where('integration_name', 'sipp')
            ->latest('id')
            ->first();

        $this->assertNotNull($run, 'Aggregate run must exist after the throw.');
        $this->assertSame(IntegrationRunStatus::Failed, $run->status, 'Run must be finalized as failed, not left at running.');
        $this->assertNotNull($run->finished_at, 'finished_at must be set on the failed run.');
        $this->assertSame('boom mid-loop', $run->error_message);
        $this->assertFalse(
            Cache::has('homepage:payload'),
            'Terminal failed run must still clear homepage:payload.',
        );

        // Lock was released by the finally block — a fresh sync can acquire it.
        $freshLock = Cache::lock('sipp-sync', 900);
        $this->assertTrue($freshLock->get(), 'Lock must be released after the throwable.');
        $freshLock->release();
    }

    public function test_reconciliation_persists_last_seen_at_and_clears_deactivated_at(): void
    {
        $today = now()->format('Y-m-d');
        [$year] = explode('-', $today);
        // Match the case_number produced by recognizedWithRowsHtmlForDate() so the
        // parser yields the same natural key as the seeded row.
        $caseNumber = "11/Pdt.G/{$year}/PN.Tgt";
        // Legacy identity shape (case|date|time|agenda) left over from before the
        // natural-key migration: reconciliation must still find this row.
        $legacyExternalId = sha1(implode('|', [$caseNumber, $today, '', 'Mediasi']));

        // Pre-existing inactive row with deactivated_at set — a confident re-fetch
        // should reactivate it and clear deactivated_at while stamping last_seen_at.
        $existing = SippSchedule::query()->create([
            'external_id' => $legacyExternalId,
            'hearing_date' => $today,
            'case_number' => $caseNumber,
            'agenda' => 'Mediasi',
            'source_url' => 'https://1.1.1.1/seeded',
            'is_active' => false,
            'deactivated_at' => now()->subHour(),
        ]);

        Http::fake([
            $this->searchUrl($today) => Http::response($this->recognizedWithRowsHtmlForDate($today)),
            '1.1.1.1/*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        app(SippSyncService::class)->syncRollingWindow();

        $row = $existing->fresh();
        $this->assertNotNull($row, 'Pre-existing row must still exist after sync.');
        $this->assertTrue($row->is_active, 'Row must be reactivated by a confident re-fetch.');
        $this->assertNull($row->deactivated_at, 'deactivated_at must be cleared on reactivation.');
        $this->assertNotNull($row->last_seen_at, 'last_seen_at must be persisted through reconciliation.');
        $this->assertSame(sha1($caseNumber.'|'.$today), $row->external_id, 'The legacy identity is replaced by the natural key.');
    }

    private function searchUrl(string $date): string
    {
        [$year, $month, $day] = explode('-', $date);

        return self::SIPP_BASE.'/search/1/'.$day.'/'.$month.'/'.$year;
    }

    private function recognizedEmptyHtmlForDate(string $date): string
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
            <tr><td colspan="7" align="center">Data Tidak diTemukan</td></tr>
        </tbody></table>
        <div id="pageTitle"><b>JADWAL SIDANG - {$indo}</b></div>
        </body></html>
        HTML;
    }

    private function recognizedWithRowsHtmlForDate(string $date): string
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
        <div class="total_perkara">Total : 2 Perkara</div>
        <div id="pageTitle"><b>JADWAL SIDANG - {$indo}</b></div>
        </body></html>
        HTML;
    }

    private function indoDate(string $day, string $month, string $year): string
    {
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

        return $day.' '.($months[(int) $month - 1] ?? 'Jan').'. '.$year;
    }

    private function sippApiSettings(): void
    {
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_schedule_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/sipp-base/list_jadwal_sidang', 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang', 'is_public' => true],
        );
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'sipp_test_key', 'is_public' => false],
        );
    }

    private function apiItem(string $caseNumber, string $date, ?string $party = null): array
    {
        return [
            'no_perkara' => $caseNumber,
            'jenis_perkara' => 'Perceraian',
            'jenis_alur' => 'perdata',
            'tanggal' => $date,
            'hari' => 'Selasa',
            'jam_mulai' => '09:00:00',
            'jam_selesai' => '09:30:00',
            'agenda' => 'Sidang '.$caseNumber,
            'ruangan' => 'Ruang 1',
            'sidang_keliling' => false,
            'pihak_dipublikasikan' => $party !== null,
            'pihak_label' => $party !== null ? 'Pihak' : null,
            'pihak' => $party,
        ];
    }

    public function test_sipp_api_sync_maps_json_rows_and_hard_deletes_missing_ones(): void
    {
        $this->travelTo(Carbon::create(2026, 7, 7));
        $this->sippApiSettings();
        $today = now(config('app.timezone'))->format('Y-m-d');

        $stale = SippSchedule::query()->create([
            'external_id' => 'stale-html-row',
            'hearing_date' => $today,
            'hearing_time' => '08:00',
            'case_number' => '99/Hapus/2026/PN.Tgt',
            'agenda' => 'Baris lama yang tidak dikirim API lagi',
            'source_url' => 'https://1.1.1.1/sipp-base/list_jadwal_sidang',
            'is_active' => true,
        ]);

        Http::fake(function (Request $request) {
            if (str_contains($request->url(), '/sipp-api/api/v1/jadwal-sidang')) {
                $page = (string) ($request['page'] ?? '1');
                $requestedDate = (string) $request['tanggal'];

                $items = $page === '1'
                    ? [$this->apiItem('11/Pdt/2026/PN.Tgt', $requestedDate, 'Pihak A')]
                    : [$this->apiItem('22/Pid/2026/PN.Tgt', $requestedDate)];

                return Http::response([
                    'status' => true,
                    'meta' => ['total' => 2, 'total_pages' => 2, 'page' => (int) $page, 'per_page' => 50],
                    'data' => $items,
                ]);
            }

            // The HTML scraper path must never run while the API answers.
            return Http::response('<html>scraper must not be used</html>', 500);
        });

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame('success', $summary->status);

        $this->assertDatabaseHas('sipp_schedules', [
            'case_number' => '11/Pdt/2026/PN.Tgt',
            'parties_summary' => 'Pihak: Pihak A',
            'is_active' => true,
        ]);
        $this->assertDatabaseHas('sipp_schedules', [
            'case_number' => '22/Pid/2026/PN.Tgt',
            'hearing_time' => '09:00',
            'is_active' => true,
        ]);

        // Pagination page 2 was actually requested.
        Http::assertSent(fn (Request $request) => str_contains($request->url(), 'page=2'));
        // The key rides in the header, never the URL.
        Http::assertSent(fn (Request $request) => $request->hasHeader('X-API-KEY', 'sipp_test_key'));

        $this->assertNull(
            SippSchedule::query()->find($stale->getKey()),
            'Rows the API no longer returns are hard deleted for that date.',
        );
    }

    public function test_sipp_sync_falls_back_to_html_scraping_when_the_api_fails(): void
    {
        $this->travelTo(Carbon::create(2026, 7, 7));
        $this->sippApiSettings();
        $today = now(config('app.timezone'))->format('Y-m-d');
        $todayUrl = 'https://1.1.1.1/sipp-base/list_jadwal_sidang/search/1/'.implode('/', array_reverse(explode('-', $today)));

        Http::fake([
            '1.1.1.1/sipp-api/*' => Http::response('<html>403 flood protection</html>', 403),
            $todayUrl => Http::response(file_get_contents(base_path('tests/Fixtures/Sipp/recognized-with-rows.html'))),
            '1.1.1.1/sipp-base/*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame('success', $summary->status);
        $this->assertGreaterThan(0, SippSchedule::query()->count());
    }

    public function test_sipp_sync_uses_html_scraping_when_no_api_key_is_configured(): void
    {
        $this->travelTo(Carbon::create(2026, 7, 7));
        Setting::query()->updateOrCreate(
            ['key' => 'sipp_schedule_url'],
            ['group' => 'integrations', 'value' => 'https://1.1.1.1/sipp-base/list_jadwal_sidang', 'is_public' => true],
        );
        $today = now(config('app.timezone'))->format('Y-m-d');
        $todayUrl = 'https://1.1.1.1/sipp-base/list_jadwal_sidang/search/1/'.implode('/', array_reverse(explode('-', $today)));

        Http::fake([
            $todayUrl => Http::response(file_get_contents(base_path('tests/Fixtures/Sipp/recognized-with-rows.html'))),
            '1.1.1.1/sipp-base/*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        $summary = app(SippSyncService::class)->syncRollingWindow();

        $this->assertSame('success', $summary->status);
        $this->assertGreaterThan(0, SippSchedule::query()->count());
    }
}
