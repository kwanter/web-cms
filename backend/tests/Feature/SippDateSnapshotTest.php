<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\IntegrationRun;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SippDateSnapshotTest extends TestCase
{
    use RefreshDatabase;

    private const DATE = '2026-10-15';

    private const API_URL = 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang';

    private const BASE_URL = 'https://1.1.1.1/sipp-base/list_jadwal_sidang';

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        foreach (['sipp_schedule_url' => self::BASE_URL, 'sipp_api_url' => self::API_URL, 'sipp_api_key' => 'sipp_test_key'] as $key => $value) {
            Setting::query()->updateOrCreate(['key' => $key], ['group' => 'integrations', 'value' => $value, 'is_public' => false]);
        }
    }

    private function fakeSipp(bool $empty = false): void
    {
        Http::fake([
            '1.1.1.1/sipp-api/*' => Http::response([
                'status' => true,
                'meta' => ['total' => $empty ? 0 : 1, 'total_pages' => $empty ? 0 : 1, 'page' => 1, 'per_page' => 50],
                'data' => $empty ? [] : [[
                    'no_perkara' => '11/Pdt/2026/PN.Tgt', 'tanggal' => self::DATE,
                    'jam_mulai' => '09:00:00', 'agenda' => 'Sidang Pertama',
                    'ruangan' => 'Ruang 1', 'pihak_dipublikasikan' => false,
                ]],
            ]),
            '1.1.1.1/sipp-base/*' => Http::response('', 500),
        ]);
    }

    public function test_the_snapshot_carries_the_prepared_rows_that_were_reconciled(): void
    {
        $this->fakeSipp();
        $snapshot = app(SippSyncService::class)->syncDateForPush(self::DATE);
        $this->assertTrue($snapshot->isSuccessful());
        $this->assertSame(self::DATE, $snapshot->date);
        $this->assertCount(1, $snapshot->rows);
        $this->assertSame('11/Pdt/2026/PN.Tgt', $snapshot->rows[0]['case_number']);
        $this->assertSame(self::DATE, $snapshot->rows[0]['hearing_date']);
        $this->assertSame(sha1('11/Pdt/2026/PN.Tgt|'.self::DATE), $snapshot->rows[0]['external_id']);
        $this->assertSame('09:00', $snapshot->rows[0]['hearing_time']);
        $this->assertSame(self::API_URL, $snapshot->rows[0]['source_url']);
        $this->assertSame('Sidang Pertama', $snapshot->rows[0]['agenda']);
    }

    public function test_the_snapshot_is_not_affected_by_a_later_local_change(): void
    {
        $this->fakeSipp();
        $snapshot = app(SippSyncService::class)->syncDateForPush(self::DATE);
        SippSchedule::query()->whereDate('hearing_date', self::DATE)->update(['agenda' => 'LOCAL CHANGE']);
        $this->assertSame('Sidang Pertama', $snapshot->rows[0]['agenda']);
        $this->assertSame('LOCAL CHANGE', SippSchedule::query()->whereDate('hearing_date', self::DATE)->value('agenda'));
    }

    public function test_a_failed_fetch_reports_a_failure_and_no_rows(): void
    {
        Http::fake(['1.1.1.1/*' => Http::response('failed', 500)]);
        $snapshot = app(SippSyncService::class)->syncDateForPush(self::DATE);
        $this->assertFalse($snapshot->isSuccessful());
        $this->assertSame([], $snapshot->rows);
        $this->assertNotNull($snapshot->failureMessage);
    }

    public function test_a_complete_empty_snapshot_is_successful_but_empty(): void
    {
        $this->fakeSipp(true);
        $snapshot = app(SippSyncService::class)->syncDateForPush(self::DATE);
        $this->assertTrue($snapshot->isSuccessful());
        $this->assertTrue($snapshot->isEmpty());
    }

    public function test_the_lock_held_state_is_reported_instead_of_a_snapshot(): void
    {
        $this->fakeSipp();
        $run = IntegrationRun::query()->create([
            'integration_name' => 'sipp', 'source' => self::BASE_URL,
            'status' => 'running', 'started_at' => now(),
        ]);
        Cache::lock('sipp-sync', 600)->block(5, function () use ($run): void {
            $snapshot = app(SippSyncService::class)->syncDateForPush(self::DATE);
            $this->assertFalse($snapshot->lockAcquired);
            $this->assertFalse($snapshot->isSuccessful());
            $this->assertSame([], $snapshot->rows);
            $this->assertSame($run->id, $snapshot->activeRunId);
        });
        Http::assertNothingSent();
    }

    public function test_sync_date_still_returns_a_summary_without_payload_rows(): void
    {
        $this->fakeSipp();
        $summary = app(SippSyncService::class)->syncDate(self::DATE);
        $this->assertSame(SippSyncService::STATUS_SUCCESS, $summary->status);
        $this->assertSame([self::DATE], $summary->successfulDates);
        $this->assertArrayNotHasKey('rows', $summary->toArray());
    }
}
