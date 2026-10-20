<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\CaseStatistic;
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
        {--skip-schedules : Do not sync/push the hearing schedule}
        {--skip-statistics : Do not sync/push case statistics}';

    protected $description = 'Sync SIPP locally (LAN) and push the result to the production CMS API.';

    public function handle(SippSyncService $service): int
    {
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
        $period = "{$year}-{$month}";

        $this->info("Menyinkronkan statistik perkara {$period} dari SIPP (jaringan lokal)...");

        try {
            $service->syncStatistics($month, $year);
        } catch (Throwable $exception) {
            $this->error('Sinkronisasi statistik lokal gagal: '.$exception->getMessage());

            return false;
        }

        $rows = CaseStatistic::query()
            ->where('period', $period)
            ->get()
            ->map(fn (CaseStatistic $row): array => [
                'case_type' => $row->case_type,
                'classification' => $row->classification,
                'sisa_bulan_lalu' => $row->sisa_bulan_lalu,
                'perkara_masuk' => $row->perkara_masuk,
                'putus' => $row->putus,
                'minutasi' => $row->minutasi,
                'belum_minutasi' => $row->belum_minutasi,
                'sisa' => $row->sisa,
            ])
            ->all();

        if ($rows === []) {
            $this->warn("Tidak ada baris statistik untuk periode {$period}; tidak ada yang dikirim.");

            return false;
        }

        return $this->post($target, '/api/v1/admin/case-statistics/import', $token, [
            'period' => $period,
            'rows' => $rows,
        ], sprintf('Statistik: %d baris periode %s dikirim ke %s.', count($rows), $period, $target));
    }

    /** @param array<string, mixed> $payload */
    private function post(string $target, string $path, string $token, array $payload, string $successMessage): bool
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

        $this->info($successMessage);

        return true;
    }
}
