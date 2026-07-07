<?php

namespace App\Support\Integrations;

use App\Models\CaseStatistic;
use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class SippSyncService
{
    public function sync(?string $sourceUrl = null, ?string $date = null): int
    {
        $sourceUrl ??= IntegrationSettings::sippScheduleUrl();

        // SSRF prevention: only allow requests to the configured SIPP host
        $allowedHost = parse_url(IntegrationSettings::sippScheduleUrl(), PHP_URL_HOST);
        $requestedHost = parse_url($sourceUrl, PHP_URL_HOST);
        if ($requestedHost !== null && $requestedHost !== $allowedHost) {
            throw new \InvalidArgumentException('SIPP sync URL host must match configured SIPP domain: '.$allowedHost);
        }

        // If date provided, use the SIPP search endpoint: /list_jadwal_sidang/search/1/{DD/MM/YYYY}
        // Preserve the original Y-m-d requested date for the parser's date-match invariant.
        $requestedDate = null;
        if ($date !== null && $date !== '') {
            $requestedDate = $date;
            // SIPP expects DD/MM/YYYY format in the URL path
            $parts = explode('-', $date);
            if (count($parts) === 3) {
                $urlDate = $parts[2].'/'.$parts[1].'/'.$parts[0]; // DD/MM/YYYY
                $sourceUrl = rtrim($sourceUrl, '/').'/search/1/'.$urlDate;
            }
        }

        $run = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => $sourceUrl,
            'status' => 'running',
            'started_at' => now(),
        ]);

        try {
            $response = Http::timeout(20)->get($sourceUrl)->throw();
            $result = $this->parsePage($response->body(), $sourceUrl, $requestedDate);

            // Parser only reports; orchestration (T2) decides per-date
            // deactivation. For the current single-date sync entrypoint we
            // upsert only when the parser is confident and reconcilable.
            if ($result->canReconcile) {
                foreach ($result->rows as $schedule) {
                    SippSchedule::query()->updateOrCreate(
                        ['external_id' => $schedule['external_id']],
                        $schedule
                    );
                }
            }

            $run->update([
                'status' => 'success',
                'items_synced' => count($result->rows),
                'finished_at' => now(),
                'meta_json' => [
                    'outcome' => $result->outcome,
                    'can_reconcile' => $result->canReconcile,
                    'warnings' => $result->warnings,
                    'markers' => $result->markers,
                ],
            ]);

            return count($result->rows);
        } catch (Throwable $exception) {
            $run->update([
                'status' => 'failed',
                'error_message' => $exception->getMessage(),
                'finished_at' => now(),
            ]);

            throw $exception;
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    /**
     * Parse a SIPP schedule HTML page into a typed, confidence-gated result.
     *
     * The parser only REPORTS via {@see SippScheduleParseResult::$canReconcile};
     * it never deactivates or upserts rows. Orchestration (T2) acts on the verdict.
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
        // SIPP echoes the requested date inside row cells; an empty page carries no
        // date cell, so we only enforce this when a requested date was supplied AND
        // the page is not the explicit empty marker.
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
     * Skips the header row (first `<tr>` with `No` / `Tanggal Sidang` cells) and
     * the explicit `Data Tidak diTemukan` empty-marker row, which must never
     * leak through as a malformed data row.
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

            // Header row: "No" + header labels.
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
     * Shape a recognized cell array into a SippSchedule upsert payload, or null if it is not a data row.
     *
     * @param  list<string>  $cells
     * @return array<string, mixed>|null
     */
    protected function shapeRow(array $cells, string $sourceUrl): ?array
    {
        // Pattern A (date in $cells[1]): cells[0]=No, cells[1]=date, cells[2]=case,
        //   cells[3]=Sidang Keliling (TIDAK/YA), cells[4]=Ruangan, cells[5]=Agenda, cells[6]=Detil
        // Pattern B (no date row): cells[0]=No, cells[1]=case_number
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
        // Pattern A: agenda=cells[5], courtroom=cells[4]. Pattern B: agenda=cells[count-2], courtroom=cells[count-1].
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

    /**
     * Detect the SIPP explicit empty marker (`Data Tidak diTemukan`) anywhere in the table.
     * Case-insensitive — note the internal capital `T` in `diTemukan`.
     */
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
        // Normalize: lowercase + strip the internal capitalization quirks of "diTemukan".
        $normalized = mb_strtolower(preg_replace('/\s+/', ' ', $text) ?? '');

        // Match "data tidak ditemukan" tolerantly (any spacing/casing of the middle word).
        return (bool) preg_match('/data\s+tidak\s+di\s*temukan/i', $normalized);
    }

    /**
     * Verify the requested date appears in the page (row cells or another schedule marker).
     * Accepts `Y-m-d`, `DD/MM/YYYY`, and Indonesian `DD Mon. YYYY` forms.
     */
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

        // "07 Jul. 2026" and "7 Jul. 2026"; SIPP uses dotted abbreviations.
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
        // Matches: "07 Apr. 2026", "Selasa, 15 Jan. 2026", "Kamis, 15 Jan. 2026"
        return (bool) preg_match('/^(?:\w+,\s+)?\d{1,2}\s+\w{3,4}\.?\s+\d{4}$/i', trim($value));
    }

    protected function isCaseNumber(string $value): bool
    {
        // Matches: "31/Pdt.G/2025/PN Tgt", "1/Pid.Sus-Anak/2026/PN Tgt"
        return (bool) preg_match('/\/[\w-]{2,4}\.[\w-]+\//i', $value);
    }

    /**
     * @param  array<int, string>  $cells
     */
    protected function extractDate(array $cells): ?string
    {
        foreach ($cells as $cell) {
            // YYYY-MM-DD (ISO)
            if (preg_match('/\b(\d{4}-\d{2}-\d{2})\b/', $cell, $matches) === 1) {
                return $matches[1];
            }

            // DD/MM/YYYY
            if (preg_match('/\b(\d{2}\/\d{2}\/\d{4})\b/', $cell, $matches) === 1) {
                [$day, $month, $year] = explode('/', $matches[1]);

                return "{$year}-{$month}-{$day}";
            }

            // Indonesian: "15 Jan. 2026" or "Selasa, 07 Apr. 2026"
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
     *
     * @return int Number of rows synced
     */
    public function syncStatistics(string $month, string $year): int
    {
        $baseUrl = IntegrationSettings::sippScheduleUrl();
        // Derive stats URL from schedule URL: replace /list_jadwal_sidang with /statistik_perkara
        $statsUrl = Str::replaceLast('/list_jadwal_sidang', '/statistik_perkara', $baseUrl);

        $run = IntegrationRun::query()->create([
            'integration_name' => 'sipp_stats',
            'source' => $statsUrl,
            'status' => 'running',
            'started_at' => now(),
        ]);

        try {
            $response = Http::timeout(20)->asForm()->post($statsUrl, [
                'bulan' => $month,
                'tahun' => $year,
            ])->throw();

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
                'status' => 'success',
                'items_synced' => $synced,
                'finished_at' => now(),
            ]);

            return $synced;
        } catch (Throwable $exception) {
            $run->update([
                'status' => 'failed',
                'error_message' => $exception->getMessage(),
                'finished_at' => now(),
            ]);

            throw $exception;
        }
    }

    /**
     * Parse the SIPP statistik_perkara HTML table.
     *
     * The table has 31 fixed rows:
     *   Rows 1-22  = perdata classifications
     *   Rows 23-31 = pidana classifications
     *
     * Columns: No, Klasifikasi, Sisa Bulan Lalu, Perkara Masuk, Putus, Minutasi, Belum Minutasi, Sisa
     *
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

            // Skip header rows
            $firstCell = mb_strtolower($cells[0] ?? '');
            if ($firstCell === 'no' || $firstCell === '' || ! is_numeric($cells[0] ?? null)) {
                continue;
            }

            // Need at least 8 columns: No, Klasifikasi, + 6 numeric fields
            if (\count($cells) < 8) {
                continue;
            }

            $classification = $cells[1] ?? '';
            if ($classification === '' || $classification === 'Total') {
                continue;
            }

            // SIPP table row numbers are in the first cell:
            //   1-22  = perdata
            //   23-31 = pidana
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
