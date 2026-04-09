# SIPP Schedule Parser Fix

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan.

## Objective

Fix the SIPP schedule HTML parser so that it correctly:
1. Skips header/date-only rows (garbage rows in DB)
2. Extracts `case_number` from the correct cell regardless of SIPP page structure variations
3. Removes the `Jam` column from the CMS table since the SIPP main listing has no time column

---

## Problem Analysis

### SIPP Table Structure (live data)

```
| No | Tanggal Sidang | Nomor Perkara | Sidang Keliling | Ruangan | Agenda | Detil |
| 1  | Kamis, 15 Jan. 2026 | 31/Pdt.G/2025/PN Tgt | TIDAK | Koesoemah Atmadja | Agenda... | [Detil] |
```

- **No time column exists** in the SIPP main listing — `hearing_time` cannot be populated from this page
- HTML cells map: `$cells[0]`=No, `$cells[1]`=Tanggal, `$cells[2]`=Nomor Perkara, `$cells[3]`=Sidang Keliling, `$cells[4]`=Ruangan, `$cells[5]`=Agenda

### Current DB State (19 records)

| ID | case_number | hearing_date | hearing_time | Problem |
|----|-------------|-------------|--------------|---------|
| 1-2 | Valid (e.g. `12/Pdt.G/2026/PN.Tgt`) | ✅ | ✅ | Correct |
| 3 | `Tanggal Sidang` | null | null | **Header row** — should have been skipped |
| 4-19 | `Selasa, 07 Apr. 2026` | null | null | **Date text in case_number cell** — parser fell back to wrong cell |

### Root Cause

In `extractRows()`, the code does:
```php
$caseNumber = $cells[1] ?? $cells[0] ?? null;
```

For the Jan 15 data: `$cells[1]` = date text, `$cells[0]` = row number → parser falls back to row number (1, 2, 3...) and then `extractDate()` finds "15 Jan. 2026" inside the row number cell → `case_number = "1"` (garbage).

For the Apr 7 data: `$cells[1]` = empty (no cell rendered), `$cells[0]` = "Selasa, 07 Apr. 2026" → same fallback → `case_number = "Selasa, 07 Apr. 2026"` (garbage).

The header row (`<th>` cells) also gets processed because the XPath query includes both `./th|./td`.

---

## Files to Change

| File | Change |
|------|--------|
| `backend/app/Support/Integrations/SippSyncService.php` | Fix `extractRows()` to skip garbage rows, use correct cell for case_number |
| `frontend/src/app/cms/dashboard/sipp-schedules/page.tsx` | Remove "Jam" column |
| `backend/database/` | Migration to delete garbage rows from DB |

---

## Task 1: Fix SippSyncService `extractRows()`

**File:** `backend/app/Support/Integrations/SippSyncService.php`

### Problems to fix:

1. **Skip header rows:** Rows where `$cells[0]` = "No" or `$cells[1]` contains "Tanggal Sidang"
2. **Skip date-only rows:** Rows where `$cells[2]` (Nomor Perkara cell) is empty or contains a date pattern (regex: `/\d{1,2}\s+\w+\.?\s+\d{4}/i` for "07 Apr. 2026" or "15 Jan. 2026")
3. **Correct cell mapping:** For rows with `$cells[1]` = date text and `$cells[2]` = case_number (e.g. "31/Pdt.G/2025/PN Tgt"), use `$cells[2]` directly
4. **Header guard:** Also check `$cells[0]` and `$cells[1]` for header text

### New `extractRows()` logic:

```php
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

        // Skip header rows: "No" in first cell or "Tanggal Sidang" in second
        $firstCell = mb_strtolower($cells[0] ?? '');
        if ($firstCell === 'no' || Str::contains($firstCell, ['tanggal', 'nomor perkara', 'no perkara'])) {
            continue;
        }

        $secondCell = $cells[1] ?? '';

        // Row is valid only if case_number ($cells[2]) exists and is NOT a date string
        $caseNumberCandidate = trim($cells[2] ?? '');
        if ($caseNumberCandidate === '' || $this->isDateString($caseNumberCandidate)) {
            // Fallback: check if $cells[1] is actually a date (date-only row) → skip
            if ($this->isDateString($secondCell) || $secondCell === '') {
                continue;
            }
            // If $cells[2] is empty but $cells[1] looks like a case number, use it
            if ($this->isCaseNumber($secondCell)) {
                $caseNumber = $secondCell;
            } else {
                continue;
            }
        } else {
            $caseNumber = $caseNumberCandidate;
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
                && $cell !== ''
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
    return (bool) preg_match('/^\d{1,2}\s+\w+\.?\s+\d{4}$/i', trim($value));
}

protected function isCaseNumber(string $value): bool
{
    return (bool) preg_match('/\/\w+\.\w+\//i', $value);
}
```

### Also update `is_active` default — remove from upsert since existing rows should not be deactivated

---

## Task 2: Remove "Jam" column from CMS table

**File:** `frontend/src/app/cms/dashboard/sipp-schedules/page.tsx`

- Remove `<TableHead>Jam</TableHead>` header
- Remove `<TableCell>{s.hearing_time}</TableCell>` data cell
- Update both `colSpan={5}` values (already correct from previous fix)

---

## Task 3: Clean up existing garbage DB records

Run a targeted delete to remove rows where `case_number` is a date string or header text:

```php
// In a new artisan command or tinker:
SippSchedule::whereRaw("case_number LIKE '%Apr%2026%' OR case_number LIKE '%Jan%2026%' OR case_number = 'Tanggal Sidang' OR case_number ~ '^[0-9]+$'")->delete();
```

Or via Tinker:
```
php artisan tinker --execute="App\Models\SippSchedule::whereRaw(\"case_number ~ '^[0-9]+$' OR case_number = 'Tanggal Sidang'\")->delete();"
```

## Progress

- [x] Task 1: SippSyncService extractRows() fixed + Indonesian date parsing — `ecad26d`
- [x] Task 2: Removed "Jam" column from CMS table — `ecad26d`
- [x] Task 3: Deleted 17 garbage DB rows — 2 valid rows remain

**Backend:** 73 tests, 303 assertions ✅
**Frontend:** 15 tests, lint clean ✅

---

## Out of Scope

- Fetching actual party data from SIPP detail pages (N+1 problem, JavaScript-loaded)
- Fetching actual time from SIPP detail pages
- Cron/scheduling the sync command