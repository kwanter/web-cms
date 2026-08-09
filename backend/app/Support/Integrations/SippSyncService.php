<?php

declare(strict_types=1);

namespace App\Support\Integrations;

use App\Models\CaseStatistic;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class SippSyncService
{
    private const LOCK_KEY = 'sipp-sync';

    private const LOCK_TTL_SECONDS = 900;

    public const STATUS_RUNNING = 'running';

    public const STATUS_SUCCESS = 'success';

    public const STATUS_PARTIAL = 'partial';

    public const STATUS_FAILED = 'failed';

    /**
     * Legacy single-date sync entrypoint. Still returns an int for callers that
     * only care about the row count. Prefer {@see syncDate()} / {@see syncRollingWindow()}
     * for new code — those return a structured {@see SippSyncSummary} and create
     * the proper aggregate IntegrationRun.
     */
    public function sync(?string $sourceUrl = null, ?string $date = null): int
    {
        $sourceUrl ??= IntegrationSettings::sippScheduleUrl();

        // SSRF prevention: only allow requests to the configured SIPP host.
        $allowedHost = parse_url(IntegrationSettings::sippScheduleUrl(), PHP_URL_HOST);
        $requestedHost = parse_url($sourceUrl, PHP_URL_HOST);
        if ($requestedHost !== null && $requestedHost !== $allowedHost) {
            throw new \InvalidArgumentException('SIPP sync URL host must match configured SIPP domain: '.$allowedHost);
        }

        // Preserve the original Y-m-d requested date for the parser's date-match invariant.
        $requestedDate = null;
        if ($date !== null && $date !== '') {
            $requestedDate = $date;
            // SIPP expects DD/MM/YYYY in the URL path.
            $parts = explode('-', $date);
            if (count($parts) === 3) {
                $urlDate = $parts[2].'/'.$parts[1].'/'.$parts[0];
                $sourceUrl = rtrim($sourceUrl, '/').'/search/1/'.$urlDate;
            }
        }

        $run = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => $sourceUrl,
            'status' => self::STATUS_RUNNING,
            'started_at' => now(),
        ]);

        try {
            // SSRF guard: reject private/internal hosts and redirect targets.
            SafeOutboundUrl::validate($sourceUrl);

            $response = Http::timeout(20)
                ->withOptions(['allow_redirects' => false])
                ->get($sourceUrl);

            if ($response->redirect()) {
                throw new \RuntimeException("SIPP sync URL {$sourceUrl} returned a redirect; redirects are not allowed.");
            }

            $response->throw();
            $result = $this->parsePage($response->body(), $sourceUrl, $requestedDate);

            // Legacy single-date path: gate upserts on canReconcile (T1 confidence gate).
            $upserted = 0;
            if ($result->canReconcile) {
                $upserted = $this->upsertReturnedRows($result->rows);
            }

            $run->update([
                'status' => self::STATUS_SUCCESS,
                'items_synced' => $upserted,
                'finished_at' => now(),
                'meta_json' => [
                    'outcome' => $result->outcome,
                    'can_reconcile' => $result->canReconcile,
                    'warnings' => $result->warnings,
                    'markers' => $result->markers,
                ],
            ]);

            $this->invalidatePublicCaches();

            return $upserted;
        } catch (Throwable $exception) {
            $run->update([
                'status' => self::STATUS_FAILED,
                'error_message' => $exception->getMessage(),
                'finished_at' => now(),
            ]);

            $this->invalidatePublicCaches();

            throw $exception;
        }
    }

    /**
     * Sync the backend-local rolling window: today through today + 14 days, in app timezone.
     *
     * One aggregate `sipp` IntegrationRun represents the whole operation. Per-date
     * outcomes (success/failed/unrecognized) are aggregated into the run's meta_json
     * and surfaced as a {@see SippSyncSummary}.
     *
     * Locked entrances (scheduled skips, admin 409) do NOT create a new run row.
     * Locked entrances still fire the public-cache invalidation hook so visible
     * status metadata refreshes.
     */
    public function syncRollingWindow(): SippSyncSummary
    {
        return $this->runWithLock(
            $this->buildRollingWindowDates(),
            sourceUrl: IntegrationSettings::sippScheduleUrl(),
            date: null,
            isRolling: true,
        );
    }

    /**
     * Sync a single specific date (used by selected-date manual admin sync).
     * Persists the result for admin visibility even when the date is outside
     * the public rolling window — but `SippSchedule::public()` still hides it
     * outside today..today+14d.
     */
    public function syncDate(string $date): SippSyncSummary
    {
        // Validate Y-m-d format up front; date_match invariant depends on it.
        $parsed = Carbon::createFromFormat('Y-m-d', $date);
        if ($parsed === false || $parsed->format('Y-m-d') !== $date) {
            throw new \InvalidArgumentException("Invalid date format, expected Y-m-d: {$date}");
        }

        return $this->runWithLock(
            [$date],
            sourceUrl: IntegrationSettings::sippScheduleUrl(),
            date: $date,
            isRolling: false,
        );
    }

    /**
     * Shared orchestration: acquire lock, create aggregate run, per-date fetch+reconcile,
     * finalize run, fire public cache invalidation. Releases the lock via block callback.
     *
     * @param  list<string>  $dates  Y-m-d dates the operation will attempt.
     */
    protected function runWithLock(array $dates, string $sourceUrl, ?string $date, bool $isRolling): SippSyncSummary
    {
        $lock = Cache::lock(self::LOCK_KEY, self::LOCK_TTL_SECONDS);

        if (! $lock->get()) {
            // Another sync is in flight. Do NOT create a new IntegrationRun row.
            $activeRun = IntegrationRun::query()
                ->where('integration_name', 'sipp')
                ->where('status', self::STATUS_RUNNING)
                ->latest('started_at')
                ->latest('id')
                ->first();

            $summary = new SippSyncSummary(
                status: self::STATUS_RUNNING,
                requestedDates: $dates,
                lock: ['acquired' => false],
                activeRunId: $activeRun?->getKey(),
                runId: null,
                date: $date,
            );

            // Locked/skipped still fires the post-run cache invalidation hook —
            // visible status metadata can change.
            $this->invalidatePublicCaches();

            return $summary;
        }

        $run = null;
        $successful = [];
        $failed = [];
        $warnings = [];
        $rowsUpserted = 0;
        $rowsDeactivated = 0;

        try {
            $run = IntegrationRun::query()->create([
                'integration_name' => 'sipp',
                'source' => $sourceUrl,
                'status' => self::STATUS_RUNNING,
                'started_at' => now(),
                'meta_json' => [
                    'operation' => $isRolling ? 'rolling_window' : 'single_date',
                    'requested_dates' => $dates,
                ],
            ]);

            foreach ($dates as $targetDate) {
                $outcome = $this->syncOneDate($sourceUrl, $targetDate);

                $successful[] = $targetDate;
                $rowsUpserted += $outcome['rows_upserted'];
                $rowsDeactivated += $outcome['rows_deactivated'];
                $warnings = array_merge($warnings, $outcome['warnings']);

                if (! $outcome['success']) {
                    // Pop the date we optimistically appended — it actually failed.
                    array_pop($successful);
                    $failed[] = ['date' => $targetDate, 'message' => $outcome['failure_message']];
                }
            }

            $status = $this->aggregateStatus($dates, $successful, $failed);

            $run->update([
                'status' => $status,
                'items_synced' => $rowsUpserted,
                'finished_at' => now(),
                'meta_json' => [
                    'operation' => $isRolling ? 'rolling_window' : 'single_date',
                    'requested_dates' => $dates,
                    'successful_dates' => $successful,
                    'failed_dates' => $failed,
                    'warnings' => $warnings,
                    'rows_upserted' => $rowsUpserted,
                    'rows_deactivated' => $rowsDeactivated,
                ],
            ]);

            $this->invalidatePublicCaches();

            return new SippSyncSummary(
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
            );
        } catch (Throwable $e) {
            // A non-HTTP Throwable mid-loop would otherwise leave the aggregate run
            // stuck at status=running. Finalize as failed, preserving whatever
            // partial state accumulated, then fire the terminal cache-clear hook.
            // Rethrow so the CLI/admin caller still sees the error.
            if ($run instanceof IntegrationRun) {
                $run->update([
                    'status' => self::STATUS_FAILED,
                    'items_synced' => $rowsUpserted,
                    'finished_at' => now(),
                    'error_message' => $e->getMessage(),
                    'meta_json' => [
                        'operation' => $isRolling ? 'rolling_window' : 'single_date',
                        'requested_dates' => $dates,
                        'successful_dates' => $successful,
                        'failed_dates' => $failed,
                        'warnings' => $warnings,
                        'rows_upserted' => $rowsUpserted,
                        'rows_deactivated' => $rowsDeactivated,
                        'fatal_error' => $e->getMessage(),
                    ],
                ]);
            }

            // Terminal failed run clears public caches per the plan. Also covers
            // the case where $run was never created (pre-create throw): the lock
            // is still released by the finally block below.
            $this->invalidatePublicCaches();

            throw $e;
        } finally {
            optional($lock)->release();
        }
    }

    /**
     * Fetch + reconcile a single date. Returns a per-date result array; never
     * throws so a single date failure does not abort the rolling operation.
     *
     * @return array{success:bool, rows_upserted:int, rows_deactivated:int, warnings:list<string>, failure_message:?string}
     */
    protected function syncOneDate(string $baseUrl, string $date): array
    {
        $urlDate = Carbon::createFromFormat('Y-m-d', $date)
            ->format('d/m/Y');
        $sourceUrl = rtrim($baseUrl, '/').'/search/1/'.$urlDate;

        try {
            // SSRF guard: reject private/internal hosts and redirect targets.
            SafeOutboundUrl::validate($sourceUrl);

            $response = Http::timeout(20)
                ->withOptions(['allow_redirects' => false])
                ->get($sourceUrl);

            if ($response->redirect()) {
                throw new \RuntimeException("SIPP sync URL {$sourceUrl} returned a redirect; redirects are not allowed.");
            }

            $response->throw();
        } catch (Throwable $exception) {
            return [
                'success' => false,
                'rows_upserted' => 0,
                'rows_deactivated' => 0,
                'warnings' => [],
                'failure_message' => 'fetch: '.$exception->getMessage(),
            ];
        }

        $result = $this->parsePage($response->body(), $sourceUrl, $date);

        if (! $result->canReconcile) {
            // Per plan: failed/unrecognized/date-mismatch → leave existing active rows for that date.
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
            ];
        }

        $upserted = $this->upsertReturnedRows($result->rows);

        $deactivated = $this->deactivateMissingRowsForDate($date, $result->rows);

        return [
            'success' => true,
            'rows_upserted' => $upserted,
            'rows_deactivated' => $deactivated,
            'warnings' => $result->warnings,
            'failure_message' => null,
        ];
    }

    /**
     * Upsert parsed rows. Bumps `last_seen_at` on existing rows so audit trail
     * distinguishes "freshly fetched" from "leftover from prior sync".
     *
     * @param  list<array<string, mixed>>  $rows
     */
    protected function upsertReturnedRows(array $rows): int
    {
        $now = now();
        $count = 0;

        foreach ($rows as $schedule) {
            SippSchedule::query()->updateOrCreate(
                ['external_id' => $schedule['external_id']],
                array_merge($schedule, [
                    'is_active' => true,
                    'last_seen_at' => $now,
                    'deactivated_at' => null,
                ])
            );
            $count++;
        }

        return $count;
    }

    /**
     * Mark active rows for `$date` inactive when they were NOT returned by the
     * current confident fetch. Reconciliation is strictly scoped by hearing_date;
     * failed/unrecognized fetches skip this entirely.
     *
     * @param  list<array<string, mixed>>  $returnedRows
     */
    protected function deactivateMissingRowsForDate(string $date, array $returnedRows): int
    {
        $returnedIds = array_column($returnedRows, 'external_id');

        $query = SippSchedule::query()
            ->whereDate('hearing_date', $date)
            ->where('is_active', true)
            ->whereNotIn('external_id', $returnedIds);

        $count = (clone $query)->count();
        if ($count === 0) {
            return 0;
        }

        $query->update([
            'is_active' => false,
            'deactivated_at' => now(),
        ]);

        return $count;
    }

    /**
     * Aggregate status: failed if zero successful dates, partial if some succeed,
     * success if all succeed.
     *
     * @param  list<string>  $requested
     * @param  list<string>  $successful
     * @param  list<array{date:string, message:string}>  $failed
     */
    protected function aggregateStatus(array $requested, array $successful, array $failed): string
    {
        if ($successful === []) {
            return self::STATUS_FAILED;
        }

        if ($failed !== [] || count($successful) < count($requested)) {
            return self::STATUS_PARTIAL;
        }

        return self::STATUS_SUCCESS;
    }

    /**
     * @return list<string>
     */
    protected function buildRollingWindowDates(): array
    {
        $start = now(config('app.timezone'))->startOfDay();
        $dates = [];

        for ($i = 0; $i <= 14; $i++) {
            $dates[] = $start->copy()->addDays($i)->toDateString();
        }

        return $dates;
    }

    /**
     * Shared post-run cache invalidation. Hook is unconditional so admin status
     * metadata refreshes after every terminal state (success/partial/failed/locked).
     */
    protected function invalidatePublicCaches(): void
    {
        Cache::forget('homepage:payload');
    }

    /**
     * Parse a SIPP schedule HTML page into a typed, confidence-gated result.
     *
     * The parser only REPORTS via {@see SippScheduleParseResult::$canReconcile};
     * it never deactivates or upserts rows. Orchestration (this class) acts on the verdict.
     *
     * @param  string  $html  Raw HTML body from the SIPP fetch.
     * @param  string  $sourceUrl  Canonical source URL (for diagnostics + row payload).
     * @param  string|null  $requestedDate  Requested hearing date (`Y-m-d`) for the date-match invariant.
     */
    public function parsePage(string $html, string $sourceUrl, ?string $requestedDate = null): SippScheduleParseResult
    {
        $warnings = [];
        $markers = [
            'source_url' => $sourceUrl,
            'requested_date' => $requestedDate,
            'table_found' => false,
            'headers_found' => [],
            'empty_marker' => false,
            'row_count_raw' => 0,
        ];

        if (trim($html) === '') {
            $warnings[] = 'Empty HTML body.';

            return new SippScheduleParseResult(
                rows: [],
                outcome: SippScheduleParseResult::OUTCOME_UNRECOGNIZED,
                canReconcile: false,
                warnings: $warnings,
                markers: $markers,
            );
        }

        libxml_use_internal_errors(true);

        $document = new \DOMDocument;
        $document->loadHTML($html, LIBXML_NONET);
        $xpath = new \DOMXPath($document);

        // Confidence check 1: expected schedule table present.
        $tableNode = $xpath->query("//table[@id='tablePerkaraAll']")->item(0);
        $markers['table_found'] = $tableNode instanceof \DOMElement;

        if (! $markers['table_found']) {
            $warnings[] = 'Expected schedule table #tablePerkaraAll not found.';

            return new SippScheduleParseResult(
                rows: [],
                outcome: SippScheduleParseResult::OUTCOME_UNRECOGNIZED,
                canReconcile: false,
                warnings: $warnings,
                markers: $markers,
            );
        }

        // Confidence check 2: required headers detected inside the table.
        $tableText = $this->nodeText($tableNode);
        $requiredHeaders = ['Tanggal Sidang', 'Nomor Perkara', 'Ruangan', 'Agenda'];
        $markers['headers_found'] = array_values(array_filter(
            $requiredHeaders,
            fn (string $header): bool => Str::contains($tableText, $header)
        ));

        $missingHeaders = array_diff($requiredHeaders, $markers['headers_found']);
        if ($missingHeaders !== []) {
            $warnings[] = 'Missing expected headers: '.implode(', ', $missingHeaders).'.';

            return new SippScheduleParseResult(
                rows: [],
                outcome: SippScheduleParseResult::OUTCOME_UNRECOGNIZED,
                canReconcile: false,
                warnings: $warnings,
                markers: $markers,
            );
        }

        // Confidence check 3: requested-date context visible somewhere in the page.
        $emptyMarkerPresent = $this->hasEmptyMarker($xpath);
        $markers['empty_marker'] = $emptyMarkerPresent;

        if ($requestedDate !== null && ! $emptyMarkerPresent) {
            if (! $this->pageReferencesDate($tableText, $requestedDate)) {
                $warnings[] = "Requested date {$requestedDate} not referenced in schedule table.";

                return new SippScheduleParseResult(
                    rows: [],
                    outcome: SippScheduleParseResult::OUTCOME_UNRECOGNIZED,
                    canReconcile: false,
                    warnings: $warnings,
                    markers: $markers,
                );
            }
        }

        $rawRows = $this->extractRowCells($xpath, $tableNode);
        $markers['row_count_raw'] = count($rawRows);

        // Explicit empty marker: SIPP authoritatively says zero hearings for this date.
        if ($emptyMarkerPresent) {
            return new SippScheduleParseResult(
                rows: [],
                outcome: SippScheduleParseResult::OUTCOME_RECOGNIZED_EMPTY,
                canReconcile: true,
                warnings: $warnings,
                markers: $markers,
            );
        }

        $items = [];
        $dateViolations = [];
        foreach ($rawRows as $rowCells) {
            $shaped = $this->shapeRow($rowCells, $sourceUrl);

            if ($shaped === null) {
                continue;
            }

            // Date-match invariant: every recognized row must match the requested date.
            // Nullable-date rule: any null/non-matching hearing_date poisons the whole date attempt.
            if ($requestedDate !== null && $shaped['hearing_date'] !== $requestedDate) {
                $dateViolations[] = [
                    'case_number' => $shaped['case_number'],
                    'hearing_date' => $shaped['hearing_date'],
                ];

                continue;
            }

            $items[] = $shaped;
        }

        if ($dateViolations !== []) {
            $warnings[] = sprintf(
                '%d row(s) failed the date-match invariant for requested date %s; date attempt non-reconcilable.',
                count($dateViolations),
                $requestedDate ?? '(none)'
            );

            return new SippScheduleParseResult(
                rows: [],
                outcome: SippScheduleParseResult::OUTCOME_UNRECOGNIZED,
                canReconcile: false,
                warnings: $warnings,
                markers: array_merge($markers, ['date_violations' => $dateViolations]),
            );
        }

        if ($items === []) {
            // Table + headers present and date context matched, but no usable data rows
            // and no explicit empty marker — ambiguous, do not reconcile.
            $warnings[] = 'Schedule table recognized but no data rows parsed and no empty marker present.';

            return new SippScheduleParseResult(
                rows: [],
                outcome: SippScheduleParseResult::OUTCOME_UNRECOGNIZED,
                canReconcile: false,
                warnings: $warnings,
                markers: $markers,
            );
        }

        return new SippScheduleParseResult(
            rows: $items,
            outcome: SippScheduleParseResult::OUTCOME_RECOGNIZED_WITH_ROWS,
            canReconcile: true,
            warnings: $warnings,
            markers: $markers,
        );
    }

    /**
     * Extract non-header cell arrays from the schedule table's rows.
     *
     * @return list<list<string>>
     */
    protected function extractRowCells(\DOMXPath $xpath, \DOMElement $table): array
    {
        $rows = $xpath->query('.//tr', $table);
        $out = [];

        foreach ($rows as $row) {
            $cells = [];
            foreach ($xpath->query('./th|./td', $row) as $cell) {
                $cells[] = trim(preg_replace('/\s+/', ' ', $cell->textContent));
            }

            if (count($cells) < 3) {
                continue;
            }

            $firstCell = mb_strtolower($cells[0] ?? '');
            $rowJoined = mb_strtolower(implode(' ', $cells));

            if ($firstCell === 'no' || Str::contains($firstCell, ['tanggal', 'nomor perkara', 'no perkara'])) {
                continue;
            }
            if (Str::contains(mb_strtolower($cells[1] ?? ''), ['tanggal', 'nomor perkara', 'no perkara'])) {
                continue;
            }

            // Explicit empty-marker row — never a data row.
            if ($this->isEmptyMarkerText($rowJoined)) {
                continue;
            }

            $out[] = $cells;
        }

        return $out;
    }

    /**
     * @param  list<string>  $cells
     * @return array<string, mixed>|null
     */
    protected function shapeRow(array $cells, string $sourceUrl): ?array
    {
        $hasDateInSecondCell = $this->isDateString($cells[1] ?? '');
        $caseNumberIndex = $hasDateInSecondCell ? 2 : 1;
        $caseNumberCandidate = trim($cells[$caseNumberIndex] ?? '');

        if ($caseNumberCandidate === '' || $this->isDateString($caseNumberCandidate)) {
            return null;
        }

        if (! $this->isCaseNumber($caseNumberCandidate)) {
            return null;
        }

        $caseNumber = $caseNumberCandidate;
        $dateValue = $this->extractDate($cells);
        $hearingTime = $this->extractTime($cells);
        $agenda = $hasDateInSecondCell
            ? ($cells[5] ?? null)
            : ($cells[count($cells) - 2] ?? null);
        $courtroom = $hasDateInSecondCell
            ? ($cells[4] ?? null)
            : ($cells[count($cells) - 1] ?? null);
        $parties = collect($cells)
            ->filter(fn (string $cell): bool => $cell !== $caseNumber
                && $cell !== $agenda
                && $cell !== $courtroom
                && $cell !== ''
                && $cell !== '[Detil]'
                && ! in_array(mb_strtoupper($cell), ['TIDAK', 'YA'], true)
            )
            ->implode(' | ');

        return [
            'external_id' => sha1(implode('|', [$caseNumber, $dateValue ?? '', $hearingTime ?? '', $agenda ?? ''])),
            'hearing_date' => $dateValue,
            'hearing_time' => $hearingTime,
            'case_number' => $caseNumber,
            'agenda' => $agenda,
            'courtroom' => $courtroom,
            'parties_summary' => $parties ?: null,
            'source_url' => $sourceUrl,
            'raw_payload' => $cells,
            'is_active' => true,
        ];
    }

    protected function hasEmptyMarker(\DOMXPath $xpath): bool
    {
        $table = $xpath->query("//table[@id='tablePerkaraAll']")->item(0);

        if (! $table instanceof \DOMElement) {
            return false;
        }

        return $this->isEmptyMarkerText($this->nodeText($table));
    }

    protected function isEmptyMarkerText(string $text): bool
    {
        $normalized = mb_strtolower(preg_replace('/\s+/', ' ', $text) ?? '');

        return (bool) preg_match('/data\s+tidak\s+di\s*temukan/i', $normalized);
    }

    protected function pageReferencesDate(string $pageText, string $requestedDate): bool
    {
        $iso = $requestedDate;

        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $iso) !== 1) {
            return false;
        }

        [$year, $month, $day] = explode('-', $iso);

        if (Str::contains($pageText, $iso)) {
            return true;
        }

        if (Str::contains($pageText, sprintf('%02d/%02d/%04d', (int) $day, (int) $month, (int) $year))) {
            return true;
        }

        foreach ($this->indonesianDateForms((int) $day, (int) $month, (int) $year) as $form) {
            if (Str::contains($pageText, $form)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return list<string>
     */
    protected function indonesianDateForms(int $day, int $month, int $year): array
    {
        $monthName = $this->indonesianMonthNumberToName($month);

        if ($monthName === null) {
            return [];
        }

        $forms = [];
        $zeroDay = sprintf('%02d', $day);

        foreach ([$zeroDay, (string) $day] as $d) {
            $forms[] = "{$d} {$monthName}. {$year}";
            $forms[] = "{$d} {$monthName} {$year}";
        }

        return $forms;
    }

    protected function indonesianMonthNumberToName(int $month): ?string
    {
        $map = [
            1 => 'Jan', 2 => 'Feb', 3 => 'Mar', 4 => 'Apr', 5 => 'Mei', 6 => 'Jun',
            7 => 'Jul', 8 => 'Agu', 9 => 'Sep', 10 => 'Okt', 11 => 'Nov', 12 => 'Des',
        ];

        return $map[$month] ?? null;
    }

    protected function nodeText(\DOMNode $node): string
    {
        return trim(preg_replace('/\s+/', ' ', $node->textContent) ?? '');
    }

    protected function isDateString(string $value): bool
    {
        return (bool) preg_match('/^(?:\w+,\s+)?\d{1,2}\s+\w{3,4}\.?\s+\d{4}$/i', trim($value));
    }

    protected function isCaseNumber(string $value): bool
    {
        return (bool) preg_match('/\/[\w-]{2,4}\.[\w-]+\//i', $value);
    }

    /**
     * @param  array<int, string>  $cells
     */
    protected function extractDate(array $cells): ?string
    {
        foreach ($cells as $cell) {
            if (preg_match('/\b(\d{4}-\d{2}-\d{2})\b/', $cell, $matches) === 1) {
                return $matches[1];
            }

            if (preg_match('/\b(\d{2}\/\d{2}\/\d{4})\b/', $cell, $matches) === 1) {
                [$day, $month, $year] = explode('/', $matches[1]);

                return "{$year}-{$month}-{$day}";
            }

            if (preg_match('/(\d{1,2})\s+(\w{3,4})\.?\s+(\d{4})/i', $cell, $matches) === 1) {
                $day = $matches[1];
                $monthRaw = $matches[2];
                $year = $matches[3];
                $monthNum = $this->indonesianMonthToNumber($monthRaw);

                if ($monthNum !== null) {
                    return sprintf('%s-%02d-%02d', $year, $monthNum, (int) $day);
                }
            }
        }

        return null;
    }

    protected function indonesianMonthToNumber(string $month): ?int
    {
        $map = [
            'jan' => 1, 'feb' => 2, 'mar' => 3, 'apr' => 4,
            'mei' => 5, 'jun' => 6, 'jul' => 7, 'agu' => 8,
            'ags' => 8, 'sep' => 9, 'okt' => 10, 'nov' => 11, 'des' => 12,
        ];

        return $map[mb_strtolower($month)] ?? null;
    }

    /**
     * @param  array<int, string>  $cells
     */
    protected function extractTime(array $cells): ?string
    {
        foreach ($cells as $cell) {
            if (preg_match('/\b(\d{2}:\d{2})\b/', $cell, $matches) === 1) {
                return $matches[1];
            }
        }

        return null;
    }

    /**
     * Scrape statistik perkara from SIPP and upsert into case_statistics.
     */
    public function syncStatistics(string $month, string $year): int
    {
        $baseUrl = IntegrationSettings::sippScheduleUrl();
        $statsUrl = Str::replaceLast('/list_jadwal_sidang', '/statistik_perkara', $baseUrl);

        $run = IntegrationRun::query()->create([
            'integration_name' => 'sipp_stats',
            'source' => $statsUrl,
            'status' => self::STATUS_RUNNING,
            'started_at' => now(),
        ]);

        try {
            // SSRF guard: reject private/internal hosts and redirect targets.
            SafeOutboundUrl::validate($statsUrl);

            $response = Http::timeout(20)
                ->withOptions(['allow_redirects' => false])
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
            $rows = $this->extractStatisticRows($response->body());
            $synced = 0;

            foreach ($rows as $row) {
                CaseStatistic::query()->upsert(
                    array_merge($row, ['period' => $period]),
                    ['period', 'case_type', 'classification'],
                    [
                        'sisa_bulan_lalu' => $row['sisa_bulan_lalu'],
                        'perkara_masuk' => $row['perkara_masuk'],
                        'putus' => $row['putus'],
                        'minutasi' => $row['minutasi'],
                        'belum_minutasi' => $row['belum_minutasi'],
                        'sisa' => $row['sisa'],
                    ],
                );
                $synced++;
            }

            $run->update([
                'status' => self::STATUS_SUCCESS,
                'items_synced' => $synced,
                'finished_at' => now(),
            ]);

            return $synced;
        } catch (Throwable $exception) {
            $run->update([
                'status' => self::STATUS_FAILED,
                'error_message' => $exception->getMessage(),
                'finished_at' => now(),
            ]);

            throw $exception;
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    protected function extractStatisticRows(string $html): array
    {
        libxml_use_internal_errors(true);

        $document = new \DOMDocument;
        $document->loadHTML($html, LIBXML_NONET);
        $xpath = new \DOMXPath($document);

        $rows = $xpath->query('//table[@id="tablePerkaraAll"]//tr');
        $items = [];

        foreach ($rows as $row) {
            $cells = [];
            foreach ($xpath->query('./th|./td', $row) as $cell) {
                $cells[] = trim(preg_replace('/\s+/', ' ', $cell->textContent));
            }

            $firstCell = mb_strtolower($cells[0] ?? '');
            if ($firstCell === 'no' || $firstCell === '' || ! is_numeric($cells[0] ?? null)) {
                continue;
            }

            if (\count($cells) < 8) {
                continue;
            }

            $classification = $cells[1] ?? '';
            if ($classification === '' || $classification === 'Total') {
                continue;
            }

            $rowNum = (int) ($cells[0] ?? 0);
            $caseType = $rowNum >= 23 ? 'pidana' : 'perdata';

            $items[] = [
                'case_type' => $caseType,
                'classification' => $classification,
                'sisa_bulan_lalu' => (int) ($cells[2] ?? 0),
                'perkara_masuk' => (int) ($cells[3] ?? 0),
                'putus' => (int) ($cells[4] ?? 0),
                'minutasi' => (int) ($cells[5] ?? 0),
                'belum_minutasi' => (int) ($cells[6] ?? 0),
                'sisa' => (int) ($cells[7] ?? 0),
            ];
        }

        return $items;
    }
}
