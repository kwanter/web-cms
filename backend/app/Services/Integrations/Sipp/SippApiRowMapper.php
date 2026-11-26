<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

/**
 * Maps one JSON item from the SIPP web API (api/v1/jadwal-sidang) onto the
 * same sipp_schedules row shape the HTML scraper produces.
 *
 * Identity is sha1(trimmed case|date), identical to SippHtmlParser's. Mutable
 * time and agenda never create a second schedule for the same case/date.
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
     * Map one JSON API statistics item onto the case_statistics upsert shape,
     * or null when the row is suppressed (e.g. Pidana Anak — the API blanks
     * its figures on purpose). Suppressed rows are dropped whole: their
     * figures are never read, stored, logged or pushed.
     *
     * The snapshot is authoritative, so anything that is not a valid
     * published row throws instead of being skipped — a silently dropped row
     * would break the meta.total_sisa reconciliation and the per-period
     * replacement keyed on sipp_classification_id.
     *
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>|null null = suppressed, omit everywhere
     *
     * @throws \InvalidArgumentException on any invalid published row
     */
    public static function statisticsRowFromApi(array $item, string $period): ?array
    {
        $classificationId = self::nonNegativeInt($item, 'klasifikasi', allowZero: false);

        if (! is_bool($item['disuppress'] ?? null)) {
            throw new \InvalidArgumentException('SIPP statistics row must declare its suppression status.');
        }

        if ($item['disuppress'] === true) {
            return null;
        }

        $caseType = self::caseTypeForClassification($classificationId);
        $classification = isset($item['nama']) && is_string($item['nama']) && trim($item['nama']) !== ''
            ? trim($item['nama'])
            : null;

        if ($caseType === null || $classification === null) {
            throw new \InvalidArgumentException(
                "SIPP statistics row {$classificationId} is not mappable: unknown classification or empty label.",
            );
        }

        return [
            'period' => $period,
            'sipp_classification_id' => $classificationId,
            'case_type' => $caseType,
            'classification' => $classification,
            'sisa_bulan_lalu' => self::nonNegativeInt($item, 'sisa_bulan_lalu'),
            'perkara_masuk' => self::nonNegativeInt($item, 'masuk'),
            'putus' => self::nonNegativeInt($item, 'putus'),
            'minutasi' => self::nonNegativeInt($item, 'putus_sudah_minutasi'),
            'belum_minutasi' => self::nonNegativeInt($item, 'belum_minutasi'),
            'sisa' => self::nonNegativeInt($item, 'sisa'),
        ];
    }

    /**
     * @param  array<string, mixed>  $item
     *
     * @throws \InvalidArgumentException when the value is missing or not a
     *                                   plain non-negative integer (int or digit-only string)
     */
    private static function nonNegativeInt(array $item, string $key, bool $allowZero = true): int
    {
        $value = $item[$key] ?? null;
        $valid = (is_int($value) && $value >= 0) || (is_string($value) && preg_match('/\A\d+\z/', $value) === 1);

        if (! $valid || (! $allowZero && (int) $value === 0)) {
            throw new \InvalidArgumentException(
                "SIPP statistics row field '{$key}' is missing or not a non-negative integer.",
            );
        }

        return (int) $value;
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

        // HH:MM:SS -> HH:MM (the UI carries minutes).
        $time = $rawTime !== null && $rawTime !== '' ? substr($rawTime, 0, 5) : null;

        $party = null;
        $rawPayload = $item;

        if (($item['pihak_dipublikasikan'] ?? false) === true
            && isset($item['pihak']) && is_string($item['pihak']) && $item['pihak'] !== ''
        ) {
            $label = isset($item['pihak_label']) && is_string($item['pihak_label']) && $item['pihak_label'] !== ''
                ? $item['pihak_label'].': '
                : '';
            $party = $label.$item['pihak'];
        } else {
            unset($rawPayload['pihak'], $rawPayload['pihak_label']);
        }

        return [
            'external_id' => sha1($caseNumber.'|'.($date ?? '')),
            'hearing_date' => $date,
            'hearing_time' => $time,
            'case_number' => $caseNumber,
            'agenda' => $agenda,
            'courtroom' => isset($item['ruangan']) && is_string($item['ruangan']) && $item['ruangan'] !== '' ? $item['ruangan'] : null,
            'parties_summary' => SippPartyText::normalize($party),
            'source_url' => $sourceUrl,
            'raw_payload' => $rawPayload,
            'is_active' => true,
        ];
    }
}
