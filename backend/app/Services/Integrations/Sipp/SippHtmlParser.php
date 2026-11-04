<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

use App\Services\Integrations\SippScheduleParseResult;
use Illuminate\Support\Str;

/** Pure HTML parser for SIPP schedule + statistics pages. No I/O, no DB. */
class SippHtmlParser
{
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

            return $this->unrecognized($warnings, $markers);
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

            return $this->unrecognized($warnings, $markers);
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

            return $this->unrecognized($warnings, $markers);
        }

        // Confidence check 3: requested-date context visible somewhere in the page.
        $emptyMarkerPresent = $this->hasEmptyMarker($xpath);
        $markers['empty_marker'] = $emptyMarkerPresent;

        if ($requestedDate !== null && ! $emptyMarkerPresent) {
            if (! $this->pageReferencesDate($tableText, $requestedDate)) {
                $warnings[] = "Requested date {$requestedDate} not referenced in schedule table.";

                return $this->unrecognized($warnings, $markers);
            }
        }

        $rawRows = $this->extractRowCells($xpath, $tableNode);
        $markers['row_count_raw'] = count($rawRows);

        // SIPP's totalPage variable is the item count passed to simplePagination,
        // not the number of pages. A first-page table must never erase later pages.
        preg_match_all('/\bTotal\s*:\s*([\d.,]+)\s+Perkara/i', $this->nodeText($document), $textTotals);
        preg_match_all('/\bvar\s+totalPage\s*=\s*[\'\"]?(\d+)/', $html, $scriptTotals);
        $totals = array_merge($textTotals[1], $scriptTotals[1]);
        $totalMatches = $rawRows === [] || $totals !== [];
        foreach ($totals as $total) {
            $declared = (int) str_replace([',', '.'], '', $total);
            if ($declared !== count($rawRows)) {
                $totalMatches = false;
            }
        }

        // Explicit empty marker: SIPP authoritatively says zero hearings for this date.
        if ($emptyMarkerPresent) {
            if ($rawRows !== [] || ! $totalMatches) {
                $warnings[] = 'Schedule empty marker contradicts the data rows or advertised total.';

                return $this->unrecognized($warnings, $markers);
            }

            return $this->recognizedEmpty($warnings, $markers);
        }

        $items = [];
        $dateViolations = [];
        foreach ($rawRows as $rowCells) {
            $shaped = $this->shapeRow($rowCells, $sourceUrl);

            if ($shaped === null) {
                $warnings[] = 'Schedule page contains an unrecognized data row.';

                return $this->unrecognized($warnings, $markers);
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

            return $this->unrecognized($warnings, $markers, ['date_violations' => $dateViolations]);
        }

        if (! $totalMatches) {
            $warnings[] = 'Schedule page total does not match the complete table row count.';

            return $this->unrecognized($warnings, $markers);
        }

        if ($items === []) {
            $warnings[] = 'Schedule table recognized but no data rows parsed and no empty marker present.';

            return $this->unrecognized($warnings, $markers);
        }

        return $this->recognizedWithRows($items, $warnings, $markers);
    }

    /** @return list<list<string>> */
    private function extractRowCells(\DOMXPath $xpath, \DOMElement $table): array
    {
        $rows = $xpath->query('.//tr', $table);
        $out = [];

        foreach ($rows as $row) {
            $cells = [];
            foreach ($xpath->query('./th|./td', $row) as $cell) {
                $cells[] = trim(preg_replace('/\s+/', ' ', $cell->textContent));
            }

            if ($cells === []) {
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
            if (count($cells) === 1 && $this->isEmptyMarkerText($rowJoined)) {
                continue;
            }

            $out[] = $cells;
        }

        return $out;
    }

    /** @param list<string> $cells @return array<string,mixed>|null */
    private function shapeRow(array $cells, string $sourceUrl): ?array
    {
        $hasDateInSecondCell = $this->isDateString($cells[1] ?? '');
        $caseNumberIndex = $hasDateInSecondCell ? 2 : 1;
        $caseNumberCandidate = trim($cells[$caseNumberIndex] ?? '');

        if ($caseNumberCandidate === '' || $this->isDateString($caseNumberCandidate)) {
            return null;
        }

        if (! preg_match('/\/[\w-]{2,4}\.[\w-]+\//i', $caseNumberCandidate)) {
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

        return [
            'external_id' => sha1($caseNumber.'|'.($dateValue ?? '')),
            'hearing_date' => $dateValue,
            'hearing_time' => $hearingTime,
            'case_number' => $caseNumber,
            'agenda' => $agenda,
            'courtroom' => $courtroom,
            // This table has no parties column (No | Tanggal Sidang | Nomor
            // Perkara | Sidang Keliling | Ruangan | Agenda | Detil), so there is
            // nothing to read here. Joining the leftover cells used to store
            // "1 | Kamis, 15 Okt. 2026" — the row index and date — and that junk
            // replaced real defendant data whenever the sync fell back to
            // scraping. The JSON API is the only source of parties; leave it
            // null so the UI shows its empty state instead of a wrong answer.
            'parties_summary' => null,
            'source_url' => $sourceUrl,
            'raw_payload' => $cells,
            'is_active' => true,
        ];
    }

    private function hasEmptyMarker(\DOMXPath $xpath): bool
    {
        $table = $xpath->query("//table[@id='tablePerkaraAll']")->item(0);

        if (! $table instanceof \DOMElement) {
            return false;
        }

        return $this->isEmptyMarkerText($this->nodeText($table));
    }

    private function isEmptyMarkerText(string $text): bool
    {
        $normalized = mb_strtolower(preg_replace('/\s+/', ' ', $text) ?? '');

        return (bool) preg_match('/data\s+tidak\s+di\s*temukan/i', $normalized);
    }

    private function pageReferencesDate(string $pageText, string $requestedDate): bool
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

    /** @return list<string> */
    private function indonesianDateForms(int $day, int $month, int $year): array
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

    private function indonesianMonthNumberToName(int $month): ?string
    {
        $map = [
            1 => 'Jan',
            2 => 'Feb',
            3 => 'Mar',
            4 => 'Apr',
            5 => 'Mei',
            6 => 'Jun',
            7 => 'Jul',
            8 => 'Agu',
            9 => 'Sep',
            10 => 'Okt',
            11 => 'Nov',
            12 => 'Des',
        ];

        return $map[$month] ?? null;
    }

    /**
     * Detail-page tokens from the schedule table, keyed by lowercased case number.
     *
     * SIPP publishes party names only on `/detil_jadwal_sidang/<token>`, and the
     * token sits in each row's Detil link (`onclick="detilSidang('…')"`). The
     * listing table itself carries no parties column, so this is the only way to
     * reach them from a scraped page.
     *
     * Keyed by case number because the caller holds one listing page, i.e. one
     * hearing date, where a case number appears at most once. Rows without a
     * Detil link are simply absent.
     *
     * @return array<string,string>
     */
    public function detailTokens(string $html): array
    {
        if (trim($html) === '') {
            return [];
        }

        libxml_use_internal_errors(true);

        $document = new \DOMDocument;
        $document->loadHTML($html, LIBXML_NONET);
        $xpath = new \DOMXPath($document);

        $table = $xpath->query("//table[@id='tablePerkaraAll']")->item(0);
        if (! $table instanceof \DOMElement) {
            return [];
        }

        $tokens = [];

        foreach ($xpath->query('.//tr', $table) as $row) {
            if (! $row instanceof \DOMElement) {
                continue;
            }

            $cells = [];
            foreach ($xpath->query('./th|./td', $row) as $cell) {
                $cells[] = trim(preg_replace('/\s+/', ' ', $cell->textContent) ?? '');
            }

            // Same column heuristic as shapeRow(): the date column is optional.
            $caseNumber = trim($cells[$this->isDateString($cells[1] ?? '') ? 2 : 1] ?? '');
            if ($caseNumber === '' || preg_match('/\/[\w-]{2,4}\.[\w-]+\//i', $caseNumber) !== 1) {
                continue;
            }

            foreach ($xpath->query('.//a', $row) as $anchor) {
                if (! $anchor instanceof \DOMElement) {
                    continue;
                }

                if (preg_match("/detilSidang\('([^']+)'\)/", $anchor->getAttribute('onclick'), $matches) === 1) {
                    $tokens[mb_strtolower($caseNumber)] = $matches[1];

                    break;
                }
            }
        }

        return $tokens;
    }

    private function nodeText(\DOMNode $node): string
    {
        return trim(preg_replace('/\s+/', ' ', $node->textContent) ?? '');
    }

    private function isDateString(string $value): bool
    {
        return (bool) preg_match('/^(?:\w+,\s+)?\d{1,2}\s+\w{3,4}\.?\s+\d{4}$/i', trim($value));
    }

    /** @param array<int,string> $cells */
    private function extractDate(array $cells): ?string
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
                $monthNum = $this->indonesianMonthToNumber($matches[2]);
                if ($monthNum !== null) {
                    return sprintf('%s-%02d-%02d', $matches[3], $monthNum, (int) $matches[1]);
                }
            }
        }

        return null;
    }

    private function indonesianMonthToNumber(string $month): ?int
    {
        $map = [
            'jan' => 1,
            'feb' => 2,
            'mar' => 3,
            'apr' => 4,
            'mei' => 5,
            'jun' => 6,
            'jul' => 7,
            'agu' => 8,
            'ags' => 8,
            'sep' => 9,
            'okt' => 10,
            'nov' => 11,
            'des' => 12,
        ];

        return $map[mb_strtolower($month)] ?? null;
    }

    /** @param array<int,string> $cells */
    private function extractTime(array $cells): ?string
    {
        foreach ($cells as $cell) {
            if (preg_match('/\b(\d{2}:\d{2})\b/', $cell, $matches) === 1) {
                return $matches[1];
            }
        }

        return null;
    }

    private function unrecognized(array $warnings, array $markers, array $extra = []): SippScheduleParseResult
    {
        return new SippScheduleParseResult([], SippScheduleParseResult::OUTCOME_UNRECOGNIZED, false, $warnings, array_merge($markers, $extra));
    }

    private function recognizedEmpty(array $warnings, array $markers): SippScheduleParseResult
    {
        return new SippScheduleParseResult([], SippScheduleParseResult::OUTCOME_RECOGNIZED_EMPTY, true, $warnings, $markers);
    }

    private function recognizedWithRows(array $items, array $warnings, array $markers): SippScheduleParseResult
    {
        return new SippScheduleParseResult($items, SippScheduleParseResult::OUTCOME_RECOGNIZED_WITH_ROWS, true, $warnings, $markers);
    }
}
