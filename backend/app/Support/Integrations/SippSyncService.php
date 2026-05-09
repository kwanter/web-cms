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
        $requestedHost = $sourceUrl !== null ? parse_url($sourceUrl, PHP_URL_HOST) : null;
        if ($requestedHost !== null && $requestedHost !== $allowedHost) {
            throw new \InvalidArgumentException('SIPP sync URL host must match configured SIPP domain: ' . $allowedHost);
        }

        // If date provided, use the SIPP search endpoint: /list_jadwal_sidang/search/1/{DD/MM/YYYY}
        if ($date !== null && $date !== '') {
            // SIPP expects DD/MM/YYYY format in the URL path
            $parts = explode('-', $date);
            if (count($parts) === 3) {
                $date = $parts[2] . '/' . $parts[1] . '/' . $parts[0]; // DD/MM/YYYY
            }
            $sourceUrl = rtrim($sourceUrl, '/') . '/search/1/' . $date;
        }

        $run = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => $sourceUrl,
            'status' => 'running',
            'started_at' => now(),
        ]);

        try {
            $response = Http::timeout(20)->get($sourceUrl)->throw();
            $schedules = $this->extractRows($response->body(), $sourceUrl);

            foreach ($schedules as $schedule) {
                SippSchedule::query()->updateOrCreate(
                    ['external_id' => $schedule['external_id']],
                    $schedule
                );
            }

            $run->update([
                'status' => 'success',
                'items_synced' => count($schedules),
                'finished_at' => now(),
            ]);

            return count($schedules);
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
    protected function extractRows(string $html, string $sourceUrl): array
    {
        libxml_use_internal_errors(true);

        $document = new \DOMDocument;
        $document->loadHTML($html, LIBXML_NONET);
        $xpath = new \DOMXPath($document);
        $rows = $xpath->query('//table//tr');
        $items = [];

        foreach ($rows as $row) {
            $cells = [];

            foreach ($xpath->query('./th|./td', $row) as $cell) {
                $cells[] = trim(preg_replace('/\s+/', ' ', $cell->textContent));
            }

            if (count($cells) < 3) {
                continue;
            }

            // Skip header rows: "No" in first cell, or header text in first/second cell
            $firstCell = mb_strtolower($cells[0] ?? '');
            if ($firstCell === 'no' || Str::contains($firstCell, ['tanggal', 'nomor perkara', 'no perkara'])) {
                continue;
            }
            if (Str::contains(mb_strtolower($cells[1] ?? ''), ['tanggal', 'nomor perkara', 'no perkara'])) {
                continue;
            }

            // Determine case_number cell index
            // Pattern A (date in $cells[1]): cells[0]=No, cells[1]=date, cells[2]=case_number → use cells[2]
            // Pattern B (no date row): cells[0]=No, cells[1]=case_number → use cells[1]
            $hasDateInSecondCell = $this->isDateString($cells[1] ?? '');
            $caseNumberIndex = $hasDateInSecondCell ? 2 : 1;
            $caseNumberCandidate = trim($cells[$caseNumberIndex] ?? '');

            // If no valid case number at expected index, skip
            if ($caseNumberCandidate === '' || $this->isDateString($caseNumberCandidate)) {
                continue;
            }

            // Verify it looks like a case number (contains /PN/ or similar)
            if (! $this->isCaseNumber($caseNumberCandidate)) {
                continue;
            }

            $caseNumber = $caseNumberCandidate;
            $dateValue = $this->extractDate($cells);
            $hearingTime = $this->extractTime($cells);
            // Pattern A (date in cells[1]): cells[0]=No, cells[1]=date, cells[2]=case,
            //   cells[3]=SidangKeliling, cells[4]=Ruangan, cells[5]=Agenda, cells[6]=Detil
            //   → agenda=cells[5], courtroom=cells[4]
            // Pattern B (no date): agenda=cells[count-2], courtroom=cells[count-1]
            $agenda = $hasDateInSecondCell
                ? ($cells[5] ?? null)
                : ($cells[count($cells) - 2] ?? null);
            $courtroom = $hasDateInSecondCell
                ? ($cells[4] ?? null)
                : ($cells[count($cells) - 1] ?? null);
            $parties = collect($cells)
                ->filter(fn (string $cell): bool =>
                    $cell !== $caseNumber
                    && $cell !== $agenda
                    && $cell !== $courtroom
                    && $cell !== ''
                    && $cell !== '[Detil]'
                    && ! in_array(mb_strtoupper($cell), ['TIDAK', 'YA'], true)
                )
                ->implode(' | ');

            $items[] = [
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

        return $items;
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
