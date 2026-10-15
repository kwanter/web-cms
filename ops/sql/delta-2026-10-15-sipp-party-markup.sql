-- ─────────────────────────────────────────────────────────────────────────
-- Web CMS delta pack — 2026-10-15 — SIPP party markup cleanup
-- Target: production DB via phpMyAdmin → SQL tab → paste whole file → Go
--
-- Purpose: clean `sipp_schedules.parties_summary` values that were stored with
-- SIPP's own markup, before the ingest boundary normalized it:
--
--   1. `Terdakwa: 1.NAMA Bin X<br />2.NAMA Bin Y` — the JSON API's `pihak`
--      field carries HTML. Rendered as text on the public site, the tags showed
--      literally on the schedule cards and in the perkara dialog.
--   2. `1 | Kamis, 15 Okt. 2026` — the HTML scraper used to join every leftover
--      table cell as the parties summary, so it stored the row index and the
--      date. The SIPP HTML table has no parties column at all.
--
-- The fix (commit a8186832) normalizes at ingest: `<br>` variants become
-- newlines, other tags are stripped, entities decoded. Rows inside the rolling
-- sync window heal by themselves on the next successful push — this pack is for
-- the historical tail that the runner no longer re-fetches.
--
-- Portability: nested REPLACE + CHAR(10) instead of REGEXP_REPLACE (MySQL 8
-- only) and instead of a `'\n'` literal, whose meaning inside a replacement
-- string is dialect-dependent. Runs on MySQL 5.7 and 8.x alike.
--
-- Safe to run more than once: statement 1 only touches rows that still contain
-- a `<br>`, statement 2 only rows that still match the junk pattern.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 0. Before: how much is affected? ─────────────────────────────────────
SELECT
  SUM(`parties_summary` LIKE '%<br%' OR `parties_summary` LIKE '%<BR%') AS with_markup,
  SUM(`parties_summary` REGEXP '^[0-9]+ [|] ')                          AS with_junk_index
FROM `sipp_schedules`;

-- ── 1. `<br>` variants → newline (mirrors SippPartyText::normalize()) ────
-- The dialog renders with `white-space: pre-line`, so a newline shows each
-- defendant on its own line. Four spellings cover every variant seen in the
-- data; anything exotic is left for the application normalizer (see step 3).
UPDATE `sipp_schedules`
SET `parties_summary` = NULLIF(TRIM(
      REPLACE(REPLACE(REPLACE(REPLACE(
        `parties_summary`,
        '<br />', CHAR(10)),
        '<br/>',  CHAR(10)),
        '<br>',   CHAR(10)),
        '<BR />', CHAR(10))
    ), '')
WHERE `parties_summary` LIKE '%<br%' OR `parties_summary` LIKE '%<BR%';

-- ── 2. Junk "row index | date" values → NULL ─────────────────────────────
-- The UI then shows its "belum tersedia" empty state instead of a wrong answer.
UPDATE `sipp_schedules`
SET `parties_summary` = NULL
WHERE `parties_summary` REGEXP '^[0-9]+ [|] ';

-- ── 3. Verify ────────────────────────────────────────────────────────────
-- `remaining_markup` should be 0. Anything left is a tag other than the four
-- <br> spellings above; the next push rewrites the live window with clean text.
SELECT
  SUM(`parties_summary` LIKE '%<%')                AS remaining_markup,
  SUM(`parties_summary` REGEXP '^[0-9]+ [|] ')     AS remaining_junk,
  COUNT(*)                                         AS total_rows
FROM `sipp_schedules`;
