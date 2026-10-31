<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Setting;
use App\Models\SippSchedule;
use App\Services\Integrations\SippSyncService;
use App\Support\AuthOriginConfig;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Run this on a machine that CAN reach SIPP (office LAN). It syncs SIPP
 * locally through the normal pipeline — API first, HTML scrape fallback —
 * then pushes the staged rows to the production CMS, whose own outbound
 * connection to SIPP is refused by the network path.
 *
 *   php artisan sipp:push --target=https://api.admin.pn-tanahgrogot.go.id --token=…
 *
 * The token comes from `php artisan sipp:push-token <nip>` run once on
 * production (Sanctum personal access token, admin_it user).
 */
class PushSippToProduction extends Command
{
    protected $signature = 'sipp:push
        {--target= : Base URL of the production CMS API, e.g. https://api.admin.pn-tanahgrogot.go.id}
        {--token= : Sanctum token issued from the dashboard or `sipp:push-token`}
        {--sipp-api-key= : SIPP API key; persisted in this runner\'s settings when given}
        {--month= : Statistics month (01-12). Defaults to the current month}
        {--year= : Statistics year. Defaults to the current year}
        {--date= : Reconcile one date (YYYY-MM-DD); dry run unless --apply is given}
        {--apply : Push the validated single-date snapshot; requires --date}
        {--skip-schedules : Do not sync/push the hearing schedule}
        {--skip-statistics : Do not sync/push case statistics}';

    protected $description = 'Sync SIPP locally (LAN) and push the result to the production CMS API.';

    public function handle(SippSyncService $service): int
    {
        $date = $this->option('date');
        $apply = (bool) $this->option('apply');
        if ($apply && $date === null) {
            $this->error('--apply requires --date. No synchronization was started.');

            return self::FAILURE;
        }
        if ($date !== null && $this->option('skip-schedules')) {
            $this->error('--date cannot be combined with --skip-schedules.');

            return self::FAILURE;
        }
        if ($date !== null && (! preg_match('/\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z/', (string) $date)
            || ! checkdate((int) substr((string) $date, 5, 2), (int) substr((string) $date, 8, 2), (int) substr((string) $date, 0, 4)))) {
            $this->error('Tanggal tidak valid. Format wajib YYYY-MM-DD.');

            return self::FAILURE;
        }

        $target = rtrim((string) $this->option('target'), '/');
        $token = (string) $this->option('token');
        $apiKey = (string) $this->option('sipp-api-key');

        if ($target === '') {
            try {
                $target = AuthOriginConfig::cmsApiUrl();
            } catch (\InvalidArgumentException $exception) {
                $this->error($exception->getMessage());

                return self::FAILURE;
            }
        }

        if ($token === '') {
            $this->error('Opsi --token wajib diisi. Terbitkan token dari dashboard (halaman Jadwal Sidang SIPP).');

            return self::FAILURE;
        }

        if ($apiKey !== '') {
            // The runner has no dashboard, so the key is configured here once
            // and reused by every later (cron) run.
            Setting::query()->updateOrCreate(
                ['key' => 'sipp_api_key'],
                ['group' => 'integrations', 'value' => $apiKey, 'is_public' => false],
            );

            $this->info('SIPP API key disimpan untuk runner ini.');
        }

        if ($date !== null) {
            return $this->pushSingleDate($service, $target, $token, (string) $date, $apply)
                ? self::SUCCESS : self::FAILURE;
        }

        if (! $this->option('skip-schedules') && ! $this->pushSchedules($service, $target, $token)) {
            return self::FAILURE;
        }

        if (! $this->option('skip-statistics') && ! $this->pushStatistics($service, $target, $token)) {
            return self::FAILURE;
        }

        return self::SUCCESS;
    }

    private function pushSchedules(SippSyncService $service, string $target, string $token): bool
    {
        $this->info('Menyinkronkan jadwal sidang dari SIPP (jaringan lokal)...');

        try {
            $summary = $service->syncRollingWindow();
        } catch (Throwable $exception) {
            $this->error('Sinkronisasi lokal gagal: '.$exception->getMessage());

            return false;
        }

        $dates = $summary->successfulDates;

        if ($dates === []) {
            $this->warn('Tidak ada tanggal yang berhasil disinkronkan secara lokal; tidak ada yang dikirim.');

            return false;
        }

        $rows = SippSchedule::query()
            ->where('is_active', true)
            ->where(function ($query) use ($dates): void {
                foreach ($dates as $date) {
                    $query->orWhereDate('hearing_date', $date);
                }
            })
            ->get()
            ->map(fn (SippSchedule $row): array => [
                'external_id' => $row->external_id,
                'hearing_date' => optional($row->hearing_date)->format('Y-m-d'),
                'hearing_time' => $row->hearing_time,
                'case_number' => $row->case_number,
                'agenda' => $row->agenda,
                'courtroom' => $row->courtroom,
                'parties_summary' => $row->parties_summary,
                'source_url' => $row->source_url,
                'raw_payload' => $row->raw_payload,
            ])
            ->all();

        return $this->post($target, '/api/v1/admin/sipp-schedules/import', $token, [
            'operation' => 'rolling_window_push',
            'dates' => $dates,
            'rows' => $rows,
        ], sprintf('Jadwal: %d baris untuk %d tanggal dikirim ke %s.', count($rows), count($dates), $target));
    }

    private function pushStatistics(SippSyncService $service, string $target, string $token): bool
    {
        $month = (string) ($this->option('month') ?: now()->format('m'));
        $year = (string) ($this->option('year') ?: now()->format('Y'));
        $period = sprintf('%04d-%02d', (int) $year, (int) $month);

        $capabilityUrl = $target.'/api/v1/admin/case-statistics/import-capabilities';
        try {
            $capability = Http::timeout(20)
                ->withOptions(SafeOutboundUrl::fetchOptions($capabilityUrl))
                ->withToken($token)
                ->acceptJson()
                ->get($capabilityUrl);
        } catch (Throwable $exception) {
            $this->error('Produksi tidak mendukung snapshot atau tidak dapat dijangkau; statistik tidak dikirim.');

            return false;
        }

        if (! $capability->ok() || $capability->json('snapshot') !== 'sipp-statistics-snapshot/v1') {
            $this->error('Produksi tidak mendukung snapshot statistik; tidak ada yang dikirim.');

            return false;
        }

        $this->info("Menyinkronkan statistik perkara {$period} dari SIPP (jaringan lokal)...");

        try {
            $snapshot = $service->syncStatisticsSnapshot($month, $year);
        } catch (Throwable $exception) {
            $this->error('Sinkronisasi statistik lokal gagal. Tidak ada yang dikirim ke produksi. '.$exception->getMessage());

            return false;
        }

        if ($snapshot->isEmpty()) {
            $this->warn("Snapshot statistik {$period} kosong; tidak ada yang dikirim.");

            return false;
        }

        // Payload rows are the validated source snapshot exactly; staging is
        // never reread for the push, so stale rows cannot be resent. The
        // snapshot marker tells production this is an authoritative full
        // period replacement (import deletes its own stale rows for the
        // period in one transaction).
        $rows = array_map(
            fn (array $row): array => [
                'case_type' => $row['case_type'],
                'classification' => $row['classification'],
                'sipp_classification_id' => $row['sipp_classification_id'],
                'sisa_bulan_lalu' => $row['sisa_bulan_lalu'],
                'perkara_masuk' => $row['perkara_masuk'],
                'putus' => $row['putus'],
                'minutasi' => $row['minutasi'],
                'belum_minutasi' => $row['belum_minutasi'],
                'sisa' => $row['sisa'],
            ],
            $snapshot->rows,
        );

        $suppressed = $snapshot->suppressedCount > 0
            ? "; {$snapshot->suppressedCount} klasifikasi disuppress tidak dikirim"
            : '';

        return $this->post($target, '/api/v1/admin/case-statistics/import', $token, [
            'snapshot' => 'sipp-statistics-snapshot/v1',
            'period' => $period,
            'total_sisa' => $snapshot->totalSisa,
            'rows' => $rows,
        ], sprintf('Statistik: %d baris periode %s dikirim ke %s%s.', count($rows), $period, $target, $suppressed), [
            'snapshot' => 'sipp-statistics-snapshot/v1',
            'period' => $period,
            'rows_reconciled' => count($rows),
        ]);
    }

    /** Use the captured source snapshot, never mutable staging rows, for a date repair. */
    private function pushSingleDate(SippSyncService $service, string $target, string $token, string $date, bool $apply): bool
    {
        $this->info("Fetching SIPP snapshot for {$date} from the office network...");
        try {
            $snapshot = $service->syncDateForPush($date);
        } catch (Throwable $exception) {
            $this->error('Snapshot gagal. Tidak ada yang dikirim ke produksi. '.$exception->getMessage());

            return false;
        }

        if (! $snapshot->lockAcquired) {
            $this->error('Sinkronisasi SIPP sedang berjalan. Tidak ada yang dikirim ke produksi.');

            return false;
        }
        if (! $snapshot->isSuccessful()) {
            $this->error('Snapshot gagal atau tidak lengkap. Tidak ada yang dikirim ke produksi. '.$snapshot->failureMessage);

            return false;
        }
        if ($snapshot->isEmpty()) {
            $this->error('Snapshot kosong memerlukan keputusan operator. Tidak ada yang dikirim ke produksi.');

            return false;
        }

        $count = count($snapshot->rows);
        $this->info("Validated snapshot: {$date}, {$count} rows. Target: {$target}");
        if (! $apply) {
            $this->info('Dry run: production unchanged; local staging may have changed. Use --apply only after operator approval.');

            return true;
        }

        $this->warn("Applying snapshot for {$date}: missing production rows for this date will be permanently deleted.");

        return $this->post($target, '/api/v1/admin/sipp-schedules/import', $token, [
            'operation' => 'single_date_push',
            'dates' => [$date],
            'rows' => $snapshot->rows,
        ], "Date {$date}: {$count} validated rows pushed to {$target}.");
    }

    /** @param array<string, mixed> $payload
     * @param  array<string, mixed>|null  $expectedAck
     */
    private function post(string $target, string $path, string $token, array $payload, string $successMessage, ?array $expectedAck = null): bool
    {
        $endpoint = $target.$path;

        try {
            $response = Http::timeout(120)
                ->withOptions(SafeOutboundUrl::fetchOptions($endpoint))
                ->withToken($token)
                ->acceptJson()
                ->post($endpoint, $payload);
        } catch (Throwable $exception) {
            $this->error("Gagal mengirim ke {$endpoint}: ".$exception->getMessage());

            return false;
        }

        if ($response->failed()) {
            $this->error(sprintf(
                'Produksi menolak payload (%d): %s',
                $response->status(),
                mb_substr($response->body(), 0, 300),
            ));

            return false;
        }

        if ($expectedAck !== null) {
            foreach (['status' => 'success', ...$expectedAck] as $key => $expected) {
                if ($response->json($key) !== $expected) {
                    $this->error('Produksi menerima permintaan tetapi status perubahan belum dapat dipastikan; periksa data sebelum mencoba ulang.');

                    return false;
                }
            }
        }

        $this->info($successMessage);

        return true;
    }
}
