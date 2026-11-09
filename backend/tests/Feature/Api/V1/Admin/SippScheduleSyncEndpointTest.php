<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Enums\IntegrationRunStatus;
use App\Models\IntegrationRun;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * T4 — HTTP contract for the admin SIPP schedule sync endpoint.
 *
 * Covers the four guardrails the ticket calls out:
 * - rolling sync returns 200 with success/partial + aggregate metadata.
 * - lock-held returns 409 with {lock:{acquired:false}, active_run_id} and no new row.
 * - status refresh after reload surfaces failed dates + warnings from the latest run.
 * - selected-date uses syncDate (single date), no-date uses syncRollingWindow (15 dates).
 *
 * Service-level behavior (parser, per-date reconciliation, deactivation) is
 * already covered by SippRollingSyncTest; these tests assert the controller
 * wiring + HTTP envelope + IntegrationRunResource `meta` shape only.
 */
class SippScheduleSyncEndpointTest extends TestCase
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

    public function test_rolling_sync_returns_200_with_aggregate_metadata(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $today = now()->format('Y-m-d');

        Http::fake([
            '*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/sipp-schedules/sync');

        $response->assertStatus(200);
        $response->assertJsonPath('lock.acquired', true);
        $response->assertJsonPath('status', 'success');
        $response->assertJsonPath('requested_dates.0', $today);
        // Rolling window = 15 dates.
        $this->assertCount(15, $response->json('requested_dates'));
        // Aggregate metadata is surfaced through the wrapped resource too.
        $response->assertJsonPath('data.integration_name', 'sipp');
        $response->assertJsonPath('data.meta.operation', 'rolling_window');
        $response->assertJsonPath('data.meta.rows_upserted', 0);
    }

    public function test_lock_held_returns_409_with_active_run_id_and_no_new_row(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        // Pre-existing in-flight run the service will report as the active one.
        $activeRun = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => self::SIPP_BASE,
            'status' => 'running',
            'started_at' => now(),
            'meta_json' => ['operation' => 'rolling_window', 'requested_dates' => []],
        ]);

        // Hold the service lock so the endpoint's sync attempt is the second entrant.
        Cache::lock('sipp-sync', 900)->block(5, function () use ($admin, $activeRun) {
            $response = $this->actingAs($admin, 'sanctum')
                ->postJson('/api/v1/admin/sipp-schedules/sync');

            $response->assertStatus(409);
            $response->assertJsonPath('lock.acquired', false);
            $response->assertJsonPath('active_run_id', $activeRun->id);

            // No new IntegrationRun row created by the locked attempt.
            $this->assertSame(
                1,
                IntegrationRun::query()->where('integration_name', 'sipp')->count(),
                'Locked sync attempt must not write a new IntegrationRun row.',
            );
        });
    }

    public function test_status_refresh_surfaces_failed_dates_and_warnings_from_latest_run(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $today = now()->format('Y-m-d');
        $tomorrow = now()->addDay()->format('Y-m-d');

        // Today: recognized rows. Tomorrow: HTTP failure -> failed date.
        Http::fake([
            $this->searchUrl($today) => Http::response($this->recognizedWithRowsHtmlForDate($today)),
            $this->searchUrl($tomorrow) => Http::response('', 500),
            '*' => Http::response($this->recognizedEmptyHtmlForDate($today)),
        ]);

        $sync = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/sipp-schedules/sync');
        $sync->assertStatus(200);
        // At least one date failed -> partial.
        $this->assertSame('partial', $sync->json('status'));

        // Status refresh endpoint reads the latest aggregate run, not the
        // immediate sync response — failed dates + warnings must survive a reload.
        $status = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/sipp-schedules/status');

        $status->assertStatus(200);
        $status->assertJsonPath('data.integration_name', 'sipp');
        $status->assertJsonPath('data.status', 'partial');
        $failedDates = $status->json('data.meta.failed_dates');
        $this->assertIsArray($failedDates);
        $this->assertNotEmpty($failedDates, 'Status refresh must surface failed dates from the latest run.');
        $this->assertSame($tomorrow, $failedDates[0]['date'] ?? null);
    }

    public function test_selected_date_uses_single_date_not_rolling(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $selected = now()->addDays(30)->format('Y-m-d'); // outside rolling window

        $hitUrls = [];
        Http::fake(function ($request) use (&$hitUrls, $selected) {
            $hitUrls[] = $request->url();

            return Http::response($this->recognizedWithRowsHtmlForDate($selected));
        });

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/sipp-schedules/sync', ['date' => $selected]);

        $response->assertStatus(200);
        $response->assertJsonPath('status', 'success');
        // Single-date operation: exactly one requested date + operation=single_date.
        $this->assertSame([$selected], $response->json('requested_dates'));
        $response->assertJsonPath('data.meta.operation', 'single_date');
        $this->assertCount(1, $hitUrls, 'Selected-date sync must hit exactly one SIPP URL.');
    }

    public function test_invalid_date_format_returns_422(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/sipp-schedules/sync', ['date' => '07/07/2026']);

        $response->assertStatus(422);
    }

    /**
     * The dashboard status GET is read-only (Ticket-005), but the sync path
     * still has to reconcile a dead predecessor run: a "running" row older
     * than the stale threshold means the process died mid-sync, and the next
     * sync attempt must not inherit that zombie state.
     *
     * The sweep lives on the sync path's own lock-held branch, so the request
     * is made while the service lock is held.
     */
    public function test_sync_path_still_finalizes_a_stale_running_run(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);

        $stale = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => self::SIPP_BASE,
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);

        $active = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => self::SIPP_BASE,
            'status' => 'running',
            'started_at' => now(),
        ]);

        Http::fake(['*' => Http::response($this->recognizedEmptyHtmlForDate(now()->format('Y-m-d')))]);

        Cache::lock('sipp-sync', 900)->block(5, function () use ($admin, $active): void {
            $this->actingAs($admin, 'sanctum')
                ->postJson('/api/v1/admin/sipp-schedules/sync')
                ->assertStatus(409)
                ->assertJsonPath('lock.acquired', false)
                ->assertJsonPath('active_run_id', $active->getKey());
        });

        $stale->refresh();
        $this->assertSame(
            IntegrationRunStatus::Failed,
            $stale->status,
            'Starting a sync must still finalize a dead predecessor run.',
        );
        $this->assertNotNull($stale->finished_at);
        $this->assertStringContainsString('auto-finalized', (string) $stale->error_message);

        $active->refresh();
        $this->assertSame(IntegrationRunStatus::Running, $active->status, 'A live run must not be finalized.');
    }

    public function test_sync_with_an_available_lock_finalizes_a_stale_predecessor(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $stale = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => self::SIPP_BASE,
            'status' => 'running',
            'started_at' => now()->subSeconds(901),
        ]);
        Http::fake([
            '*' => Http::response($this->recognizedEmptyHtmlForDate(now()->format('Y-m-d'))),
        ]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/sipp-schedules/sync')
            ->assertOk()
            ->assertJsonPath('lock.acquired', true)
            ->assertJsonPath('status', 'success');

        $stale->refresh();
        $this->assertSame(IntegrationRunStatus::Failed, $stale->status);
        $this->assertNotNull($stale->finished_at);
        $this->assertStringContainsString('auto-finalized', (string) $stale->error_message);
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
        </tbody></table>
        <div class="total_perkara">Total : 1 Perkara</div>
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
