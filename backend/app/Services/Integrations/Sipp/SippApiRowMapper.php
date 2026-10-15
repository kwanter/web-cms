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
     * Map a SIPP classification code onto the case_statistics case_type enum.
     * Official ranges from the SIPP web model: 111+ is pidana, 1..100 is
     * perdata, everything else (0, 101..110 gap) is unknown.
     *
     * @return string|null 'pidana'|'perdata', or null when unknown (skip).
     */
    public static function caseTypeForClassification(int $klasifikasi): ?string
    {
        if ($klasifikasi >= 111) {
            return 'pidana';
        }

        if ($klasifikasi > 0 && $klasifikasi <= 100) {
            return 'perdata';
        }

        return null;
    }

    /**
     * Map one JSON API item onto the case_statistics upsert shape, or null
     * when the row must not be stored (unknown classification, suppressed —
     * e.g. Pidana Anak — the API blanks its figures on purpose).
     *
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>|null
     */
    public static function statisticsRowFromApi(array $item, string $period): ?array
    {
        if (($item['disuppress'] ?? false) === true) {
            return null;
        }

        $caseType = self::caseTypeForClassification((int) ($item['klasifikasi'] ?? 0));
        $classification = isset($item['nama']) && is_string($item['nama']) && trim($item['nama']) !== ''
            ? trim($item['nama'])
            : null;

        if ($caseType === null || $classification === null) {
            return null;
        }

        return [
            'period' => $period,
            'case_type' => $caseType,
            'classification' => $classification,
            'sisa_bulan_lalu' => (int) ($item['sisa_bulan_lalu'] ?? 0),
            'perkara_masuk' => (int) ($item['masuk'] ?? 0),
            'putus' => (int) ($item['putus'] ?? 0),
            'minutasi' => (int) ($item['putus_sudah_minutasi'] ?? 0),
            'belum_minutasi' => (int) ($item['belum_minutasi'] ?? 0),
            'sisa' => (int) ($item['sisa'] ?? 0),
        ];
    }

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
            'parties_summary' => SippPartyText::normalize($party),
            'source_url' => $sourceUrl,
            'raw_payload' => $item,
            'is_active' => true,
        ];
    }
}
