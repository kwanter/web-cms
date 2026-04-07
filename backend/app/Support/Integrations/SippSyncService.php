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

            $caseNumber = $cells[1] ?? $cells[0] ?? null;

            if (! $caseNumber || Str::contains(Str::lower($caseNumber), ['nomor perkara', 'no perkara'])) {
                continue;
            }

            $dateValue = $this->extractDate($cells);
            $hearingTime = $this->extractTime($cells);
            $agenda = $cells[count($cells) - 2] ?? null;
            $courtroom = $cells[count($cells) - 1] ?? null;
            $parties = collect($cells)
                ->filter(fn (string $cell): bool =>
                    $cell !== $caseNumber
                    && $cell !== $agenda
                    && $cell !== $courtroom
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
                'parties_summary' => $parties,
                'source_url' => $sourceUrl,
                'raw_payload' => $cells,
                'is_active' => true,
            ];
        }

        return $items;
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
        }

        return null;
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
