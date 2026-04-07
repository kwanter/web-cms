<?php

namespace App\Support\Integrations;

use App\Models\IntegrationRun;
use App\Models\SippSchedule;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class SippSyncService
{
    public function sync(?string $sourceUrl = null): int
    {
        $sourceUrl ??= IntegrationSettings::sippScheduleUrl();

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
        $document->loadHTML($html);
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
}
