# SIPP HTML Fixtures

Real captured responses from the live court site, used to test the SIPP schedule
parser and the confidence gate described in the SIPP Rolling Schedule Cache
Technical Plan (Verification Plan → Ticket-0 prerequisite).

## Source

- Site: `https://sipp.pn-tanahgrogot.go.id`
- Endpoint: `/list_jadwal_sidang/search/1/DD/MM/YYYY` (path params: `1` = page 1,
  then the requested date in `DD/MM/YYYY`).
- Captured: 2026-07-07 (court local time), via direct HTTP GET with a browser
  User-Agent. Server returns `Content-Type: text/html; charset=UTF-8`, HTTP 200.

## Files

| File | Requested date | Outcome | Live size |
| --- | --- | --- | --- |
| `recognized-with-rows.html` | `07/07/2026` (Tue) | `recognized_with_rows` — 20 hearing rows | ~19.7 KB |
| `recognized-empty.html` | `11/07/2026` (Sat) | `recognized_empty` — 0 hearing rows, explicit empty marker | ~14.2 KB |

## Confirmed live markers

These are the structural facts the parser and tests may rely on.

### URL shape

- `/list_jadwal_sidang/search/1/DD/MM/YYYY` — confirmed. Date uses zero-padded
  `DD/MM/YYYY` (e.g. `07/07/2026`).

### Table

- Table id **`tablePerkaraAll`** — confirmed present on both with-rows and empty
  pages. This is the canonical schedule table the plan referenced.

### Headers

Headers are **not** in a `<thead>`. They are the **first `<tr>` inside
`<tbody>`**, with these seven cells in order:

| # | Cell |
| --- | --- |
| 0 | `No` |
| 1 | `Tanggal Sidang` |
| 2 | `Nomor Perkara` |
| 3 | `Sidang Keliling` |
| 4 | `Ruangan` |
| 5 | `Agenda` |
| 6 | `Detil` |

This matches the plan's expected headers (`Tanggal Sidang`, `Nomor Perkara`,
`Ruangan`, `Agenda`) and adds two more the parser should be aware of
(`Sidang Keliling`, `Detil`). Header detection should therefore NOT rely on a
`<thead>` element; it should detect the `No`/`Tanggal Sidang`/`Nomor Perkara`
text in the first row, or simply skip any row whose cell[0] is `No`.

### Data row shape (recognized-with-rows)

Seven cells per `<tr>`. Example from `07/07/2026`:

| Cell | Value | Notes |
| --- | --- | --- |
| 0 | `1` | row number |
| 1 | `Selasa, 07 Jul. 2026` | Indonesian date, includes weekday |
| 2 | `105/Pid.B/2026/PN Tgt` | case number (public record) |
| 3 | `TIDAK` | Sidang Keliling flag (`TIDAK` = no, `YA` = yes) |
| 4 | `Koesoemah Atmadja` | courtroom name (not a party name) |
| 5 | `Pemeriksaan Terdakwa` | agenda |
| 6 | `[Detil]` | detail link (see below) |

### Indonesian date format

`<weekday>, <day> <Mon>. <year>` — e.g. `Selasa, 07 Jul. 2026`,
`Senin, 13 Jul. 2026`. Weekday prefix is present on every row observed. The
3–4 letter month abbreviation uses Indonesian/Latin forms: `Jan.`, `Feb.`,
`Mar.`, `Apr.`, `Mei` (no dot), `Jun.`, `Jul.`, `Agu.`/`Ags.`, `Sep.`, `Okt.`,
`Nov.`, `Des.`. The existing parser's `indonesianMonthToNumber` map must cover
these; verify it handles `Mei` (no trailing dot) and the `Agu.`/`Ags.` variants.

### Case-number shape

`<n>/<type>/<year>/PN Tgt`, e.g. `105/Pid.B/2026/PN Tgt`, `11/Pdt.G/2026/PN Tgt`,
`111/Pid.Sus/2026/PN Tgt`. The existing `isCaseNumber` regex
(`/\/[\w-]{2,4}\.[\w-]+\//i`) matches these.

### `Detil` link token (deferred spike — do not rely on)

Each data row's `[Detil]` cell contains a link of the form
`detilSidang('<opaque-base64>')`. The plan explicitly defers adopting this token
as a stable identifier to a future spike. These fixtures **redact** the base64
payload to the literal placeholder `REDACTED_FIXTURE` (see Anonymization below),
preserving the `detilSidang('<token>')` structural shape without storing any
decodable party data.

## Recognized-empty marker (drift from plan — read this)

The plan describes `recognized_empty` as "header present, no rows". The live
shape is more specific and the parser/tests must account for it:

- The `#tablePerkaraAll` table is present.
- The header row is present (same 7 cells as above).
- Exactly **one** additional `<tr>` follows the header:
  `<tr><td colspan='7' align='center'>Data Tidak diTemukan</td></tr>`

So an empty page is **not** "tbody has zero non-header rows"; it is "tbody has
the header plus a single `Data Tidak diTemukan` row". The parser must:

1. Recognize `Data Tidak diTemukan` (case-insensitive, ignoring the internal
   capital `T` in `diTemukan`) as the explicit empty marker.
2. NOT treat that row as a data row (its single cell is not a case number).
3. Treat the page as a confident `recognized_empty` result for the requested
   date (i.e. reconciliation is allowed — SIPP authoritatively says zero
   hearings for this date).

If the parser's row-skip logic only filters on `cells[0] === 'No'` or numeric
`cells[0]`, the `Data Tidak diTemukan` row will leak through as a malformed
data row. The parser must explicitly detect this marker.

## Anonymization

- **Case numbers** kept as-is — they are public court records.
- **Courtroom names** (`Koesoemah Atmadja`, `Wirjono Prodjodikoro`) kept as-is —
  these are room identifiers at this court (named after Indonesian historical
  jurists), not party names.
- **Agenda text** kept as-is — describes the hearing phase, not people.
- **No party/litigant/prosecutor names** appear in any visible table cell.
  Parties are only reachable via the `[Detil]` link, whose
  `detilSidang('<base64>')` payload is decodable and may encode party details.
  Every such payload has been replaced with the literal `REDACTED_FIXTURE`,
  preserving the call shape but removing any decodable personal data.

## Drift summary for downstream tickets

1. **No `<thead>`.** Headers live in the first body `<tr>`. Parser header
   detection must not depend on `<thead>`.
2. **`Data Tidak diTemukan` empty marker.** `recognized_empty` is signaled by
   this explicit row, not merely by absence of data rows. See section above.
3. **`Sidang Keliling` column** is between `Nomor Perkara` and `Ruangan`. The
   existing parser's "Pattern A" (date in cells[1], case in cells[2], agenda in
   cells[5], room in cells[4]) is correct for this column order — but note
   `cells[3]` is the `TIDAK`/`YA` flag, which the parser should ignore rather
   than treat as a case number or date.
4. **`detilSidang` token** is present but redacted in these fixtures and remains
   a deferred spike per the plan.

## How to refresh

Re-fetch from the live endpoint when the page shape needs re-validation:

```bash
curl -sS -L -A "Mozilla/5.0" \
  "https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang/search/1/DD/MM/YYYY" \
  -o backend/tests/Fixtures/Sipp/<name>.html
# then redact: replace detilSidang('<payload>') with detilSidang('REDACTED_FIXTURE')
```

Pick a weekday for `recognized-with-rows` and a weekend/holiday for
`recognized-empty`. Verify the markers above are still present after any refresh.
