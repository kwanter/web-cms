<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

/**
 * Maps one JSON item from the SIPP web API (api/v1/jadwal-sidang) onto the
 * same sipp_schedules row shape the HTML scraper produces.
 *
 * The external_id formula is deliberately identical to SippHtmlParser's
 * (sha1 of case|date|time|agenda) so switching between the API and the HTML
 * source reconciles existing rows instead of duplicating them. Time is
 * normalized to HH:MM for that hash because the HTML table carries no
 * seconds.
 */
class SippApiRowMapper
{
    /**
     * @param  array<string, mixed>  $item  one element of the API's `data` array
     * @return array<string, mixed> sipp_schedules attributes for upsertReturnedRows()
     */
    public static function toRow(array $item, string $sourceUrl): array
    {
        $caseNumber = trim((string) ($item['no_perkara'] ?? ''));
        $date = isset($item['tanggal']) && is_string($item['tanggal']) ? $item['tanggal'] : null;
        $rawTime = isset($item['jam_mulai']) && is_string($item['jam_mulai']) ? $item['jam_mulai'] : null;
        $agenda = isset($item['agenda']) && is_string($item['agenda']) ? $item['agenda'] : null;

        // HH:MM:SS -> HH:MM (the identity hash and the UI carry minutes).
        $time = $rawTime !== null && $rawTime !== '' ? substr($rawTime, 0, 5) : null;

        $party = null;

        if (($item['pihak_dipublikasikan'] ?? false) === true
            && isset($item['pihak']) && is_string($item['pihak']) && $item['pihak'] !== '') {
            $label = isset($item['pihak_label']) && is_string($item['pihak_label']) && $item['pihak_label'] !== ''
                ? $item['pihak_label'].': '
                : '';
            $party = $label.$item['pihak'];
        }

        return [
            'external_id' => sha1(implode('|', [$caseNumber, $date ?? '', $time ?? '', $agenda ?? ''])),
            'hearing_date' => $date,
            'hearing_time' => $time,
            'case_number' => $caseNumber,
            'agenda' => $agenda,
            'courtroom' => isset($item['ruangan']) && is_string($item['ruangan']) && $item['ruangan'] !== '' ? $item['ruangan'] : null,
            'parties_summary' => $party,
            'source_url' => $sourceUrl,
            'raw_payload' => $item,
            'is_active' => true,
        ];
    }
}
