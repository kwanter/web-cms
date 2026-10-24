<?php

declare(strict_types=1);

namespace App\Services\Integrations;

use App\Models\CaseStatistic;
use App\Models\IntegrationRun;
use App\Services\Cache\PublicCacheInvalidator;
use App\Services\Integrations\Sipp\SippApiRowMapper;
use App\Services\Integrations\Sipp\SippHtmlParser;
use App\Services\Integrations\Sipp\SippScheduleRepository;
use App\Services\Integrations\Sipp\SippSyncCoordinator;
use App\Support\Net\HostDiagnostics;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Throwable;

/**
 * Thin orchestration coordinator for SIPP schedule + statistics sync.
 * Delegates to SippHtmlParser, SippScheduleRepository, SippSyncCoordinator.
 */
class SippSyncService
{
    private const LOCK_KEY = 'sipp-sync';

    private const LOCK_TTL_SECONDS = 600;

    public const STATUS_RUNNING = 'running';

    public const STATUS_SUCCESS = 'success';

    public const STATUS_PARTIAL = 'partial';

    public const STATUS_FAILED = 'failed';

    private SippHtmlParser $parser;

    private SippScheduleRepository $repository;

    private SippSyncCoordinator $coordinator;

    private IntegrationRunCoordinator $runCoordinator;

    public function __construct(
        ?SippHtmlParser $parser = null,
        ?SippScheduleRepository $repository = null,
        ?SippSyncCoordinator $coordinator = null,
        ?IntegrationRunCoordinator $runCoordinator = null,
    ) {
        $this->parser = $parser ?? new SippHtmlParser;
        $this->repository = $repository ?? new SippScheduleRepository;
        $this->coordinator = $coordinator ?? new SippSyncCoordinator;
        $this->runCoordinator = $runCoordinator ?? new IntegrationRunCoordinator;
    }

    /** Legacy single-date sync entrypoint. Prefer syncDate()/syncRollingWindow() for new code. */
    public function sync(?string $sourceUrl = null, ?string $date = null): int
    {
        $sourceUrl ??= IntegrationSettings::sippScheduleUrl();

        $allowedHost = parse_url(IntegrationSettings::sippScheduleUrl(), PHP_URL_HOST);
        $requestedHost = parse_url($sourceUrl, PHP_URL_HOST);
        if ($requestedHost !== null && $requestedHost !== $allowedHost) {
            throw new \InvalidArgumentException('SIPP sync URL host must match configured SIPP domain: '.$allowedHost);
        }

        $requestedDate = null;
        if ($date !== null && $date !== '') {
            $requestedDate = $date;
            $parts = explode('-', $date);
            if (count($parts) === 3) {
                $urlDate = $parts[2].'/'.$parts[1].'/'.$parts[0];
                $sourceUrl = rtrim($sourceUrl, '/').'/search/1/'.$urlDate;
            }
        }

        $run = $this->runCoordinator->start('sipp', $sourceUrl);

        try {
            // SSRF guard: DNS pin + reject private/internal hosts and redirects.
            $response = Http::timeout(20)
                ->withOptions($this->guardOptions($sourceUrl))
                ->get($sourceUrl);

            if ($response->redirect()) {
                throw new \RuntimeException("SIPP sync URL {$sourceUrl} returned a redirect; redirects are not allowed.");
            }

            $response->throw();
            $result = $this->parsePage($response->body(), $sourceUrl, $requestedDate);

            $upserted = 0;
            if ($result->canReconcile) {
                $upserted = $this->repository->upsertReturnedRows($result->rows);
            }

            $this->runCoordinator->succeed($run, $upserted, [
                'outcome' => $result->outcome,
                'can_reconcile' => $result->canReconcile,
                'warnings' => $result->warnings,
                'markers' => $result->markers,
            ]);

            $this->invalidatePublicCaches();

            return $upserted;
        } catch (Throwable $exception) {
            $this->runCoordinator->fail($run, $exception->getMessage());

            $this->invalidatePublicCaches();

            throw $exception;
        }
    }

    /** Sync rolling window: today through today+14d. Locked entrances skip without a new run row. */
    public function syncRollingWindow(): SippSyncSummary
    {
        ['summary' => $summary] = $this->runWithLock(
            $this->coordinator->buildRollingWindowDates(),
            sourceUrl: IntegrationSettings::sippScheduleUrl(),
            date: null,
            isRolling: true,
        );

        return $summary;
    }

    /** Sync a single specific date for admin manual sync. */
    public function syncDate(string $date): SippSyncSummary
    {
        $parsed = Carbon::createFromFormat('Y-m-d', $date);
        if ($parsed === false || $parsed->format('Y-m-d') !== $date) {
            throw new \InvalidArgumentException("Invalid date format, expected Y-m-d: {$date}");
        }

        ['summary' => $summary] = $this->runWithLock(
            [$date],
            sourceUrl: IntegrationSettings::sippScheduleUrl(),
            date: $date,
            isRolling: false,
        );

        return $summary;
    }

    /** Capture a validated date snapshot before releasing the synchronization lock. */
    public function syncDateForPush(string $date): SippDateSnapshot
    {
        if (! preg_match('/\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z/', $date)
            || ! checkdate((int) substr($date, 5, 2), (int) substr($date, 8, 2), (int) substr($date, 0, 4))) {
            throw new \InvalidArgumentException('Invalid date format, expected Y-m-d.');
        }

        ['summary' => $summary, 'dateRows' => $rows] = $this->runWithLock(
            [$date],
            sourceUrl: IntegrationSettings::sippScheduleUrl(),
            date: $date,
            isRolling: false,
            captureRows: true,
        );

        return new SippDateSnapshot(
            date: $date,
            status: $summary->status,
            rows: $rows,
            rowsUpserted: $summary->rowsUpserted,
            rowsDeactivated: $summary->rowsDeactivated,
            failureMessage: $summary->failedDates[0]['message'] ?? null,
            lockAcquired: $summary->lock['acquired'],
            activeRunId: $summary->activeRunId,
        );
    }

    /**
     * @param  list<string>  $dates  Y-m-d dates the operation will attempt.
     * @param  bool  $captureRows  Only used with exactly one requested date by syncDateForPush().
     * @return array{summary:SippSyncSummary, dateRows:list<array<string,mixed>>}
     */
    protected function runWithLock(array $dates, string $sourceUrl, ?string $date, bool $isRolling, bool $captureRows = false): array
    {
        // 600s: comfortably above the rolling-window worst case (15 dates ×
        // 20s fetch timeout ≈ 300s) while halving the time a lock left behind
        // by a dead process can block new syncs.
        $lock = Cache::lock(self::LOCK_KEY, self::LOCK_TTL_SECONDS);

        if (! $lock->get()) {
            // Dead-process sweep first: a "running" row older than the stale
            // threshold is finalized so it cannot block new syncs forever.
            app(IntegrationRunCoordinator::class)->finalizeStaleRuns('sipp');

            $activeRun = IntegrationRun::query()
                ->where('integration_name', 'sipp')
                ->where('status', self::STATUS_RUNNING)
                ->latest('started_at')
                ->latest('id')
                ->first();

            if ($activeRun !== null) {
                return ['summary' => $this->lockHeldSummary($dates, $date, (int) $activeRun->getKey()), 'dateRows' => []];
            }

            // Orphaned lock: no live run row exists, so the process holding
            // the lock died (deploy/restart mid-sync). Break it and retry
            // once; re-acquire is atomic, so two concurrent callers cannot
            // both win.
            $lock->forceRelease();
            $lock = Cache::lock(self::LOCK_KEY, self::LOCK_TTL_SECONDS);

            if (! $lock->get()) {
                return ['summary' => $this->lockHeldSummary($dates, $date), 'dateRows' => []];
            }

            $orphanBreakAt = now();
        } else {
            $orphanBreakAt = null;
        }

        $run = null;
        $successful = [];
        $failed = [];
        $warnings = [];
        $rowsUpserted = 0;
        $rowsDeactivated = 0;
        $dateRows = [];

        try {
            $run = $this->runCoordinator->start('sipp', $sourceUrl, [
                'operation' => $isRolling ? 'rolling_window' : 'single_date',
                'requested_dates' => $dates,
            ]);

            // Race guard for the orphan-break path: two dashboard clicks at
            // once can both break the orphan and acquire in quick succession.
            // The lower run id wins; the loser yields instead of racing a
            // second rolling window against the winner (double upserts plus
            // deactivate races would corrupt the schedule data).
            if ($orphanBreakAt !== null) {
                $raced = IntegrationRun::query()
                    ->where('integration_name', 'sipp')
                    ->where('status', self::STATUS_RUNNING)
                    ->where('id', '!=', $run->getKey())
                    ->where('started_at', '>=', $orphanBreakAt)
                    ->where('id', '<', $run->getKey())
                    ->exists();

                if ($raced) {
                    $run->update([
                        'status' => self::STATUS_FAILED,
                        'finished_at' => now(),
                        'error_message' => 'Yielded to a concurrent sync after breaking an orphaned lock.',
                        'meta_json' => $this->runMeta($isRolling, $dates, [], [], [], 0, 0, ['yielded' => true]),
                    ]);
                    $lock->release();

                    $failedDates = array_map(
                        fn (string $targetDate): array => ['date' => $targetDate, 'message' => 'yielded to a concurrent sync'],
                        $dates,
                    );

                    return ['summary' => new SippSyncSummary(
                        status: self::STATUS_FAILED,
                        requestedDates: $dates,
                        successfulDates: [],
                        failedDates: $failedDates,
                        warnings: [],
                        rowsUpserted: 0,
                        rowsDeactivated: 0,
                        lock: ['acquired' => true],
                        activeRunId: null,
                        runId: $run->getKey(),
                        date: $date,
                    ), 'dateRows' => []];
                }
            }

            foreach ($dates as $targetDate) {
                $outcome = $this->syncOneDate($sourceUrl, $targetDate);

                if ($captureRows && $outcome['success']) {
                    $dateRows = $outcome['rows'];
                }

                $successful[] = $targetDate;
                $rowsUpserted += $outcome['rows_upserted'];
                $rowsDeactivated += $outcome['rows_deactivated'];
                $warnings = array_merge($warnings, $outcome['warnings']);

                if (! $outcome['success']) {
                    array_pop($successful);
                    $failed[] = ['date' => $targetDate, 'message' => $outcome['failure_message']];
                }
            }

            $status = $this->coordinator->aggregateStatus($dates, $successful, $failed);

            $run->update([
                'status' => $status,
                'items_synced' => $rowsUpserted,
                'finished_at' => now(),
                'meta_json' => $this->runMeta($isRolling, $dates, $successful, $failed, $warnings, $rowsUpserted, $rowsDeactivated),
            ]);

            if ($status !== self::STATUS_SUCCESS) {
                Log::warning('SIPP schedule sync finished with failures.', [
                    'status' => $status,
                    'run_id' => $run->getKey(),
                    'failed_dates' => $failed,
                ]);
            }

            $this->invalidatePublicCaches();

            return ['summary' => new SippSyncSummary(
                status: $status,
                requestedDates: $dates,
                successfulDates: $successful,
                failedDates: $failed,
                warnings: $warnings,
                rowsUpserted: $rowsUpserted,
                rowsDeactivated: $rowsDeactivated,
                lock: ['acquired' => true],
                activeRunId: null,
                runId: $run->getKey(),
                date: $date,
            ), 'dateRows' => $dateRows];
        } catch (Throwable $e) {
            // Finalize as failed so run is never stuck at running.
            if ($run instanceof IntegrationRun) {
                $run->update([
                    'status' => self::STATUS_FAILED,
                    'items_synced' => $rowsUpserted,
                    'finished_at' => now(),
                    'error_message' => $e->getMessage(),
                    'meta_json' => $this->runMeta($isRolling, $dates, $successful, $failed, $warnings, $rowsUpserted, $rowsDeactivated, ['fatal_error' => $e->getMessage()]),
                ]);
            }

            Log::error('SIPP schedule sync crashed.', [
                'error' => $e->getMessage(),
                'run_id' => $run?->getKey(),
            ]);

            $this->invalidatePublicCaches();

            throw $e;
        } finally {
            optional($lock)->release();
        }
    }

    /** @param list<string> $dates Y-m-d dates the operation would have attempted. 409-shape summary for the controller when the sync lock is held. */
    protected function lockHeldSummary(array $dates, ?string $date, ?int $activeRunId = null): SippSyncSummary
    {
        $summary = new SippSyncSummary(
            status: self::STATUS_RUNNING,
            requestedDates: $dates,
            lock: ['acquired' => false],
            activeRunId: $activeRunId,
            runId: null,
            date: $date,
        );

        $this->invalidatePublicCaches();

        return $summary;
    }

    /**
     * Fetch + reconcile one date; failure does not abort the rolling operation.
     *
     * @return array{success:bool, rows_upserted:int, rows_deactivated:int, warnings:list<string>, failure_message:?string, rows:list<array<string,mixed>>}
     */
    protected function syncOneDate(string $baseUrl, string $date): array
    {
        $urlDate = Carbon::createFromFormat('Y-m-d', $date)
            ->format('d/m/Y');
        $sourceUrl = rtrim($baseUrl, '/').'/search/1/'.$urlDate;

        // Primary source: the SIPP web's own JSON API (sipp_api_key + sipp_api_url
        // settings). Falls back to the legacy HTML scrape when the key is absent
        // or the API fails — same primary/fallback split as the YouTube sync.
        $apiKey = IntegrationSettings::sippApiKey();

        if ($apiKey !== '') {
            $rows = null;
            try {
                $rows = $this->fetchApiRows($date);
            } catch (Throwable $apiException) {
                Log::warning('SIPP API sync failed; falling back to HTML scraping.', [
                    'date' => $date,
                    'error' => $apiException->getMessage(),
                ]);
            }

            if ($rows !== null) {
                return $this->reconcileFetchedDate($date, $rows);
            }
        }

        try {
            // SSRF guard: DNS pin + reject private/internal hosts and redirects.
            $response = Http::timeout(20)
                ->withOptions($this->guardOptions($sourceUrl))
                ->get($sourceUrl);

            if ($response->redirect()) {
                throw new \RuntimeException("SIPP sync URL {$sourceUrl} returned a redirect; redirects are not allowed.");
            }

            $response->throw();
        } catch (Throwable $exception) {
            // Surface what the host resolved to — a refused connection against
            // a DNS record that points somewhere unexpected (e.g. an internal
            // address) reads as an application bug otherwise.
            $diagnostic = HostDiagnostics::describe($sourceUrl);

            return [
                'success' => false,
                'rows_upserted' => 0,
                'rows_deactivated' => 0,
                'warnings' => [],
                'failure_message' => 'fetch: '.$exception->getMessage().($diagnostic !== null ? " [{$diagnostic}]" : ''),
                'rows' => [],
            ];
        }

        $result = $this->parsePage($response->body(), $sourceUrl, $date);

        if (! $result->canReconcile) {
            $failureMessage = match ($result->outcome) {
                SippScheduleParseResult::OUTCOME_UNRECOGNIZED => 'unrecognized',
                default => 'non_reconcilable',
            };

            return [
                'success' => false,
                'rows_upserted' => 0,
                'rows_deactivated' => 0,
                'warnings' => $result->warnings,
                'failure_message' => $failureMessage,
                'rows' => [],
            ];
        }

        return $this->reconcileFetchedDate($date, $result->rows, $result->warnings);
    }

    /**
     * @param  list<array<string,mixed>>  $rows
     * @param  list<string>  $warnings
     * @return array{success:bool, rows_upserted:int, rows_deactivated:int, warnings:list<string>, failure_message:?string, rows:list<array<string,mixed>>}
     */
    private function reconcileFetchedDate(string $date, array $rows, array $warnings = []): array
    {
        try {
            $prepared = $this->repository->prepareDateRows($date, $rows);
            $counts = $this->repository->reconcilePreparedDate($date, $prepared);

            return $counts + ['success' => true, 'warnings' => $warnings, 'failure_message' => null, 'rows' => $prepared];
        } catch (Throwable $exception) {
            return [
                'success' => false,
                'rows_upserted' => 0,
                'rows_deactivated' => 0,
                'warnings' => $warnings,
                'failure_message' => 'reconcile: '.$exception->getMessage(),
                'rows' => [],
            ];
        }
    }

    /**
     * Fetch one date from the SIPP web JSON API, following pagination.
     *
     * The SIPP web server sits behind Apache mod_evasive (plain-HTML 403
     * before the app ever runs) and a per-key application rate limit
     * (JSON 429), so callers must treat any throw as "fall back to scraping".
     *
     * @return list<array<string, mixed>> rows for SippScheduleRepository
     *
     * @throws \RuntimeException on any API-level failure
     */
    protected function fetchApiRows(string $date): array
    {
        $apiUrl = IntegrationSettings::sippApiUrl();
        $apiKey = IntegrationSettings::sippApiKey();
        $rows = [];
        $page = 1;
        $totalPages = 1;
        $expectedTotal = null;
        $expectedPageSize = null;

        do {
            $response = Http::timeout(20)
                ->withOptions($this->guardOptions($apiUrl))
                ->acceptJson()
                ->withHeaders(['X-API-KEY' => $apiKey])
                ->get($apiUrl, [
                    'tanggal' => $date,
                    'page' => $page,
                    'per_page' => 50,
                ]);

            // mod_evasive answers a plain HTML 403 before the application runs;
            // a JSON envelope with status=false is an application-level error.
            $contentType = (string) $response->header('Content-Type');
            $body = $response->body();

            if (! str_contains($contentType, 'json') || str_starts_with(ltrim($body), '<')) {
                throw new \RuntimeException("SIPP API returned non-JSON ({$contentType}); the web server's flood protection likely tripped — slow down.");
            }

            $response->throw();

            $payload = $response->json();

            if (! is_array($payload) || ($payload['status'] ?? false) !== true) {
                $code = is_array($payload) ? (string) data_get($payload, 'error.code', 'UNKNOWN') : 'UNKNOWN';

                throw new \RuntimeException("SIPP API error ({$code}).");
            }

            $data = $payload['data'] ?? null;
            $pages = data_get($payload, 'meta.total_pages');
            $total = data_get($payload, 'meta.total');
            $reportedPage = data_get($payload, 'meta.page');
            $pageSize = data_get($payload, 'meta.per_page');
            if (! is_array($data) || ! array_is_list($data)
                || ! is_int($pages) || $pages < 0 || $pages > 10
                || ! is_int($total) || $total < 0
                || ! is_int($pageSize) || $pageSize < 1 || $pageSize > 50
                || $reportedPage !== $page
                || ($page > 1 && ($pages !== $totalPages || $total !== $expectedTotal || $pageSize !== $expectedPageSize))
                || ($pages === 0 && ($total !== 0 || $data !== []))
                || count($data) > $pageSize
                || ($pages > 1 && $data === [])) {
                throw new \RuntimeException('SIPP API snapshot has invalid or incomplete pagination/data.');
            }

            $totalPages = $pages;
            $expectedTotal = $total;
            $expectedPageSize = $pageSize;
            foreach ($data as $item) {
                if (! is_array($item)) {
                    throw new \RuntimeException('SIPP API snapshot contains an invalid row.');
                }
                $validator = Validator::make($item, [
                    'no_perkara' => ['required', 'string', 'max:255'],
                    'tanggal' => ['required', 'date_format:Y-m-d'],
                    'jam_mulai' => ['nullable', 'string', 'max:16'],
                    'agenda' => ['nullable', 'string', 'max:255'],
                    'ruangan' => ['nullable', 'string', 'max:255'],
                    'pihak' => ['nullable', 'string'],
                ]);
                if ($validator->fails() || $item['tanggal'] !== $date) {
                    throw new \RuntimeException('SIPP API snapshot contains invalid or out-of-date row data.');
                }
                $rows[] = SippApiRowMapper::toRow($item, $apiUrl);
            }

            $page++;

            if ($page <= $totalPages) {
                usleep(300000);
            }
        } while ($page <= $totalPages);

        if (count($rows) !== $expectedTotal) {
            throw new \RuntimeException('SIPP API snapshot row count does not match its declared total.');
        }

        return $this->repository->prepareDateRows($date, $rows);
    }

    /** Unconditional post-run cache invalidation so admin status refreshes after every terminal state. */
    protected function invalidatePublicCaches(): void
    {
        app(PublicCacheInvalidator::class)->invalidate();
    }

    /** Build the aggregate meta_json for runWithLock success/catch paths. */
    private function runMeta(bool $isRolling, array $dates, array $successful, array $failed, array $warnings, int $upserted, int $deactivated, array $extra = []): array
    {
        return array_merge([
            'operation' => $isRolling ? 'rolling_window' : 'single_date',
            'requested_dates' => $dates,
            'successful_dates' => $successful,
            'failed_dates' => $failed,
            'warnings' => $warnings,
            'rows_upserted' => $upserted,
            'rows_deactivated' => $deactivated,
        ], $extra);
    }

    /** Delegates to SippHtmlParser. Public for backward compat with unit tests. */
    public function parsePage(string $html, string $sourceUrl, ?string $requestedDate = null): SippScheduleParseResult
    {
        return $this->parser->parsePage($html, $sourceUrl, $requestedDate);
    }

    /** Scrape statistik perkara from SIPP and upsert into case_statistics. */
    public function syncStatistics(string $month, string $year): int
    {
        $baseUrl = IntegrationSettings::sippScheduleUrl();
        $statsUrl = Str::replaceLast('/list_jadwal_sidang', '/statistik_perkara', $baseUrl);

        return $this->runCoordinator->run(
            'sipp_stats',
            $statsUrl,
            fn (): int => $this->fetchStatistics($statsUrl, $month, $year),
        );
    }

    protected function fetchStatistics(string $statsUrl, string $month, string $year): int
    {
        $apiKey = IntegrationSettings::sippApiKey();

        if ($apiKey !== '') {
            try {
                return $this->fetchStatisticsViaApi($apiKey, $month, $year);
            } catch (Throwable $apiException) {
                Log::warning('SIPP statistics API failed; falling back to HTML scraping.', [
                    'month' => $month,
                    'year' => $year,
                    'error' => $apiException->getMessage(),
                ]);
            }
        }

        try {
            return $this->scrapeStatistics($statsUrl, $month, $year);
        } catch (Throwable $scrapeException) {
            $diagnostic = HostDiagnostics::describe($statsUrl);

            throw new \RuntimeException(
                'Scrape statistik gagal: '.$scrapeException->getMessage()
                .($diagnostic !== null ? " [{$diagnostic}]" : ''),
                (int) $scrapeException->getCode(),
                $scrapeException,
            );
        }
    }

    /**
     * Primary source: the SIPP web JSON API (api/v1/statistik-perkara), one
     * GET per period. Suppressed classifications (e.g. Pidana Anak) arrive
     * blanked with disuppress=true and are skipped — never stored.
     */
    protected function fetchStatisticsViaApi(string $apiKey, string $month, string $year): int
    {
        $apiUrl = IntegrationSettings::sippApiUrl();
        $statistikUrl = Str::replaceLast('/jadwal-sidang', '/statistik-perkara', $apiUrl);

        if ($statistikUrl === $apiUrl) {
            throw new \RuntimeException('sipp_api_url does not point at the jadwal-sidang endpoint; cannot derive the statistics URL.');
        }

        $response = Http::timeout(20)
            ->withOptions($this->guardOptions($statistikUrl))
            ->acceptJson()
            ->withHeaders(['X-API-KEY' => $apiKey])
            ->get($statistikUrl, [
                'tahun' => $year,
                'bulan' => (int) $month,
            ]);

        $contentType = (string) $response->header('Content-Type');
        $body = $response->body();

        if (! str_contains($contentType, 'json') || str_starts_with(ltrim($body), '<')) {
            throw new \RuntimeException("SIPP statistics API returned non-JSON ({$contentType}); the web server's flood protection likely tripped.");
        }

        $response->throw();

        $payload = $response->json();

        if (! is_array($payload) || ($payload['status'] ?? false) !== true) {
            $code = is_array($payload) ? (string) data_get($payload, 'error.code', 'UNKNOWN') : 'UNKNOWN';

            throw new \RuntimeException("SIPP statistics API error ({$code}).");
        }

        $period = "{$year}-{$month}";
        $synced = 0;

        foreach (data_get($payload, 'data', []) as $item) {
            if (! is_array($item)) {
                continue;
            }

            $row = SippApiRowMapper::statisticsRowFromApi($item, $period);

            if ($row === null) {
                continue;
            }

            CaseStatistic::query()->upsert(
                $row,
                ['period', 'case_type', 'classification'],
                array_intersect_key($row, array_flip(['sisa_bulan_lalu', 'perkara_masuk', 'putus', 'minutasi', 'belum_minutasi', 'sisa'])),
            );
            $synced++;
        }

        return $synced;
    }

    protected function scrapeStatistics(string $statsUrl, string $month, string $year): int
    {
        // SSRF guard: DNS pin + reject private/internal hosts and redirects.
        $response = Http::timeout(20)
            ->withOptions($this->guardOptions($statsUrl))
            ->asForm()
            ->post($statsUrl, [
                'bulan' => $month,
                'tahun' => $year,
            ]);

        if ($response->redirect()) {
            throw new \RuntimeException("SIPP stats URL {$statsUrl} returned a redirect; redirects are not allowed.");
        }

        $response->throw();

        $period = "{$year}-{$month}";
        $rows = $this->parser->extractStatisticRows($response->body());
        $synced = 0;

        foreach ($rows as $row) {
            CaseStatistic::query()->upsert(
                array_merge($row, ['period' => $period]),
                ['period', 'case_type', 'classification'],
                array_intersect_key($row, array_flip(['sisa_bulan_lalu', 'perkara_masuk', 'putus', 'minutasi', 'belum_minutasi', 'sisa'])),
            );
            $synced++;
        }

        return $synced;
    }

    /**
     * SSRF guard options for a SIPP fetch.
     *
     * SIPP is an office-LAN service: on the push runner its hostname resolves
     * to a private address, which the guard rejects by default. The exemption
     * is env-gated (OUTBOUND_ALLOWED_PRIVATE_HOSTS) and exact-host, so the
     * strict policy stays in force for every other host and integration.
     *
     * @return array{allow_redirects: false, curl: array<int, list<string>>}
     */
    private function guardOptions(string $url): array
    {
        return SafeOutboundUrl::fetchOptions($url, (array) config('app.outbound_allowed_private_hosts', []));
    }
}
