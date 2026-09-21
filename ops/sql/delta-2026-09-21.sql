-- ─────────────────────────────────────────────────────────────────────────
-- Web CMS delta pack — 2026-09-21
-- Target: production DB via phpMyAdmin → SQL tab → paste whole file → Go
--
-- Purpose: apply migration 2026_09_19_000001 (unique surveys type+period)
-- to databases that have not had it run by a deploy yet.
--
-- Covers exactly one migration the previous delta pack
-- (delta-2026-09-13.sql, which ended at migration 57 / 2026_09_12_000002)
-- does not contain. Our app release adds NO new migrations of its own.
--
-- Every section is guarded on information_schema, so this file is safe to
-- run whether or not the migration already ran. Run once.
--
-- If you never ran delta-2026-09-13.sql, run that one FIRST, then this file.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 0. Pre-flight: duplicates would make the unique key fail (the Laravel
--       migration throws the same way). Expect ZERO rows. If rows appear,
--       STOP and dedupe those (survey_type, period) pairs first.
SELECT `survey_type`, `period`, COUNT(*) AS duplicates
FROM `surveys`
GROUP BY `survey_type`, `period`
HAVING duplicates > 1;

-- ── 1. Drop the old plain composite index if it still exists ─────────────
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys'
    AND INDEX_NAME = 'surveys_survey_type_period_index');
SET @sql := IF(@idx > 0,
  'ALTER TABLE `surveys` DROP INDEX `surveys_survey_type_period_index`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 2. Add the unique key if missing ─────────────────────────────────────
SET @uniq := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys'
    AND INDEX_NAME = 'surveys_survey_type_period_unique');
SET @sql := IF(@uniq = 0,
  'ALTER TABLE `surveys` ADD UNIQUE KEY `surveys_survey_type_period_unique` (`survey_type`,`period`)',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 3. Record the migration as applied (idempotent, keyed by name) ───────
INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_09_19_000001_add_unique_to_surveys_type_period',
       (SELECT COALESCE(MAX(`batch`), 0) + 1 FROM (SELECT `batch` FROM `migrations`) AS b)
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE m.`migration` = '2026_09_19_000001_add_unique_to_surveys_type_period'
);

-- ── Done. Verify: ────────────────────────────────────────────────────────
--   SELECT COUNT(*) FROM migrations;   -- expect 58 on a fully-updated DB
--   SELECT INDEX_NAME, NON_UNIQUE FROM information_schema.STATISTICS
--     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys'
--       AND INDEX_NAME LIKE 'surveys\_survey\_type\_period%'
--     GROUP BY INDEX_NAME, NON_UNIQUE;
--   -- expect only surveys_survey_type_period_unique with NON_UNIQUE = 0
