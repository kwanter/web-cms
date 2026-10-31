<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CaseStatistic;
use App\Models\Setting;
use App\Services\Integrations\SippSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Statistics sync reads the authoritative SIPP statistics API snapshot and
 * fails closed: the meta must echo the requested period, every row
 * (suppressed ones included) needs a unique source classification ID, and
 * the published sisa figures must sum to meta.total_sisa before anything is
 * written. There is no HTML fallback — a scrape loses source identity and
 * would leak suppressed child figures.
 */
class SippApiStatisticsTest extends TestCase
{
    use RefreshDatabase;

    private const STATS_URL = 'https://1.1.1.1/api_statistik_perkara';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'sipp_statistics.published_ids' => [1, 33, 34],
            'sipp_statistics.suppressed_ids' => [118],
        ]);

        foreach (
            [
                'sipp_schedule_url' => 'https://1.1.1.1/list_jadwal_sidang',
                'sipp_api_url' => 'https://1.1.1.1/sipp-api/api/v1/jadwal-sidang',
                'sipp_statistics_url' => self::STATS_URL,
            ] as $key => $value
        ) {
            Setting::query()->updateOrCreate(
                ['key' => $key],
                ['group' => 'integrations', 'value' => $value, 'is_public' => true],
            );
        }

        Setting::query()->updateOrCreate(
            ['key' => 'sipp_api_key'],
            ['group' => 'integrations', 'value' => 'sipp_test_key', 'is_public' => false],
        );
    }

    /** Duplicate labels (IDs 33/34) plus a suppressed child classification. */
    private function apiPayload(array $overrides = []): array
    {
        return array_merge([
            'status' => true,
            'meta' => ['periode' => 'bulan', 'tahun' => 2026, 'bulan' => 7, 'klasifikasi' => null, 'total_sisa' => 10],
            'data' => [
                $this->item(1, 'Gugatan', 8),
                $this->item(33, 'Asal Perkara', 1),
                $this->item(34, 'Asal Perkara', 1),
                $this->suppressedItem(118),
            ],
        ], $overrides);
    }

    private function item(int $id, string $nama, int $sisa): array
    {
        return [
            'klasifikasi' => $id,
            'nama' => $nama,
            'sisa_bulan_lalu' => $sisa,
            'masuk' => 3,
            'putus' => 2,
            'putus_sudah_minutasi' => 1,
            'belum_minutasi' => 1,
            'sisa' => $sisa,
            'disuppress' => false,
        ];
    }

    private function suppressedItem(int $id): array
    {
        return [
            'klasifikasi' => $id,
            'nama' => 'Pidana Anak',
            'sisa_bulan_lalu' => null,
            'masuk' => null,
            'putus' => null,
            'putus_sudah_minutasi' => null,
            'belum_minutasi' => null,
            'sisa' => null,
            'disuppress' => true,
        ];
    }

    private function fakeStats(mixed $body, int $status = 200): void
    {
        Http::fake([
            self::STATS_URL.'*' => Http::response($body, $status),
        ]);
    }

    /** A period row the sync must leave untouched on every failure path. */
    private function seedUntouchableRow(): void
    {
        DB::table('case_statistics')->insert([
            'period' => '2026-06',
            'case_type' => 'perdata',
            'classification' => 'Untouchable',
            'sisa' => 5,
            'sipp_classification_id' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_statistics_sync_stores_published_snapshot_rows_with_source_ids(): void
    {
        $this->fakeStats($this->apiPayload());

        $count = app(SippSyncService::class)->syncStatistics('07', '2026');

        // Suppressed ID 118 is validated then omitted: 3 published rows.
        $this->assertSame(3, $count);
        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-07',
            'case_type' => 'perdata',
            'classification' => 'Gugatan',
            'sipp_classification_id' => 1,
            'sisa' => 8,
        ]);
        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-07',
            'sipp_classification_id' => 33,
            'classification' => 'Asal Perkara',
            'sisa' => 1,
        ]);
        $this->assertDatabaseHas('case_statistics', [
            'period' => '2026-07',
            'sipp_classification_id' => 34,
            'classification' => 'Asal Perkara',
            'sisa' => 1,
        ]);
        $this->assertSame(3, CaseStatistic::query()->where('period', '2026-07')->count());
        $this->assertDatabaseMissing('case_statistics', ['classification' => 'Pidana Anak']);
    }

    public function test_statistics_sync_replaces_stale_rows_within_the_period_only(): void
    {
        $this->seedUntouchableRow();
        DB::table('case_statistics')->insert([
            ['period' => '2026-07', 'case_type' => 'perdata', 'classification' => 'Stale Source Row', 'sisa' => 99, 'sipp_classification_id' => 999, 'created_at' => now(), 'updated_at' => now()],
            ['period' => '2026-07', 'case_type' => 'pidana', 'classification' => 'Legacy Manual Row', 'sisa' => 42, 'sipp_classification_id' => null, 'created_at' => now(), 'updated_at' => now()],
        ]);
        $this->fakeStats($this->apiPayload());

        app(SippSyncService::class)->syncStatistics('07', '2026');

        $this->assertSame(3, CaseStatistic::query()->where('period', '2026-07')->count());
        $this->assertDatabaseMissing('case_statistics', ['classification' => 'Stale Source Row']);
        $this->assertDatabaseMissing('case_statistics', ['classification' => 'Legacy Manual Row']);
        $this->assertDatabaseHas('case_statistics', ['period' => '2026-06', 'classification' => 'Untouchable', 'sisa' => 5]);
    }

    public function test_statistics_sync_rejects_missing_zero_sisa_classification(): void
    {
        config([
            'sipp_statistics.published_ids' => [1, 33, 34],
            'sipp_statistics.suppressed_ids' => [118],
        ]);
        DB::table('case_statistics')->insert([
            'period' => '2026-07',
            'case_type' => 'perdata',
            'classification' => 'Zero-sisa source row',
            'sipp_classification_id' => 34,
            'sisa' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $payload = $this->apiPayload([
            'meta' => ['periode' => 'bulan', 'tahun' => 2026, 'bulan' => 7, 'klasifikasi' => null, 'total_sisa' => 9],
            'data' => [$this->item(1, 'Gugatan', 8), $this->item(33, 'Asal Perkara', 1), $this->suppressedItem(118)],
        ]);
        $this->fakeStats($payload);

        $this->expectException(\RuntimeException::class);
        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
        } finally {
            $this->assertDatabaseHas('case_statistics', ['period' => '2026-07', 'sipp_classification_id' => 34]);
        }
    }

    public function test_statistics_sync_fails_closed_when_meta_does_not_echo_the_period(): void
    {
        $this->seedUntouchableRow();
        $payload = $this->apiPayload(['meta' => ['periode' => 'bulan', 'tahun' => 2025, 'bulan' => 7, 'klasifikasi' => null, 'total_sisa' => 10]]);
        $this->fakeStats($payload);

        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
            $this->fail('Expected the stale meta period to throw.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('invalid envelope', $exception->getMessage());
        }

        $this->assertSame(1, CaseStatistic::query()->count());
        $this->assertDatabaseMissing('case_statistics', ['period' => '2026-07']);
    }

    public function test_statistics_sync_fails_closed_on_duplicate_source_ids(): void
    {
        $this->seedUntouchableRow();

        foreach (
            [
                'duplicate published rows' => [$this->item(33, 'Asal Perkara', 5), $this->item(33, 'Asal Perkara', 5)],
                'duplicate with a suppressed row' => [$this->item(1, 'Gugatan', 10), $this->suppressedItem(118), $this->suppressedItem(118)],
            ] as $data
        ) {
            $this->fakeStats($this->apiPayload(['data' => $data]));

            try {
                app(SippSyncService::class)->syncStatistics('07', '2026');
                $this->fail('Expected the duplicate classification ID to throw.');
            } catch (\RuntimeException $exception) {
                $this->assertStringContainsString('duplicate classification ID', $exception->getMessage());
            }
        }

        $this->assertSame(1, CaseStatistic::query()->count());
        $this->assertDatabaseMissing('case_statistics', ['period' => '2026-07']);
    }

    public function test_statistics_sync_fails_closed_when_published_sisa_does_not_sum_to_total(): void
    {
        $this->seedUntouchableRow();
        $payload = $this->apiPayload(['meta' => ['periode' => 'bulan', 'tahun' => 2026, 'bulan' => 7, 'klasifikasi' => null, 'total_sisa' => 99]]);
        $this->fakeStats($payload);

        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
            $this->fail('Expected the sisa reconciliation mismatch to throw.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('incomplete', $exception->getMessage());
            $this->assertStringContainsString('total_sisa', $exception->getMessage());
        }

        $this->assertSame(1, CaseStatistic::query()->count());
        $this->assertDatabaseMissing('case_statistics', ['period' => '2026-07']);
    }

    /** @return array<string, array{mixed, int, string}> */
    public static function unavailableSourceProvider(): array
    {
        return [
            'proven 404 endpoint' => ['<html><body>404 not found</body></html>', 404, 'non-JSON'],
            'server error' => [['status' => false, 'error' => ['code' => 'INTERNAL']], 500, '500'],
            'flood protection' => ['<html>403 forbidden</html>', 403, 'non-JSON'],
        ];
    }

    #[DataProvider('unavailableSourceProvider')]
    public function test_statistics_sync_fails_closed_when_the_api_is_unavailable(mixed $body, int $status, string $expected): void
    {
        $this->seedUntouchableRow();
        $this->fakeStats($body, $status);

        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
            $this->fail('Expected the unavailable statistics source to throw.');
        } catch (\Throwable $exception) {
            $this->assertStringContainsString($expected, $exception->getMessage());
        }

        // No HTML fallback ran, and nothing was written.
        Http::assertSent(fn (Request $request): bool => str_starts_with($request->url(), self::STATS_URL));
        $this->assertSame(1, CaseStatistic::query()->count());
        $this->assertDatabaseMissing('case_statistics', ['period' => '2026-07']);
    }

    public function test_filtered_snapshot_does_not_delete_existing_period(): void
    {
        $this->seedUntouchableRow();
        $payload = $this->apiPayload(['meta' => ['periode' => 'bulan', 'tahun' => 2026, 'bulan' => 7, 'klasifikasi' => 1, 'total_sisa' => 10]]);
        $this->fakeStats($payload);
        $this->expectException(\RuntimeException::class);
        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
        } finally {
            $this->assertSame(1, CaseStatistic::query()->count());
        }
    }

    public function test_all_suppressed_snapshot_does_not_delete_existing_period(): void
    {
        $this->seedUntouchableRow();
        $payload = $this->apiPayload([
            'meta' => ['periode' => 'bulan', 'tahun' => 2026, 'bulan' => 7, 'klasifikasi' => null, 'total_sisa' => 0],
            'data' => [$this->suppressedItem(118)],
        ]);
        $this->fakeStats($payload);
        $this->expectException(\RuntimeException::class);
        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
        } finally {
            $this->assertSame(1, CaseStatistic::query()->count());
        }
    }

    public function test_statistics_sync_fails_closed_on_an_empty_snapshot(): void
    {
        $this->seedUntouchableRow();
        $payload = $this->apiPayload(['data' => []]);
        $this->fakeStats($payload);

        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
            $this->fail('Expected the empty snapshot to throw.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('invalid envelope', $exception->getMessage());
        }

        $this->assertSame(1, CaseStatistic::query()->count());
        $this->assertDatabaseMissing('case_statistics', ['period' => '2026-07']);
    }

    public function test_statistics_sync_requires_the_api_key(): void
    {
        Setting::query()->where('key', 'sipp_api_key')->update(['value' => '']);
        Http::fake();

        try {
            app(SippSyncService::class)->syncStatistics('07', '2026');
            $this->fail('Expected the missing API key to throw.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('sipp_api_key', $exception->getMessage());
        }

        Http::assertNothingSent();
    }

    public function test_statistics_sync_rejects_invalid_period_arguments_before_any_fetch(): void
    {
        Http::fake();

        foreach ([['13', '2026'], ['00', '2026'], ['07', '26']] as [$month, $year]) {
            try {
                app(SippSyncService::class)->syncStatistics($month, $year);
                $this->fail('Expected the invalid period to throw.');
            } catch (\InvalidArgumentException $exception) {
                $this->assertStringContainsString('Invalid statistics period', $exception->getMessage());
            }
        }

        Http::assertNothingSent();
    }
}
