-- ─────────────────────────────────────────────────────────────────────────
-- Web CMS delta pack — 2026-09-13 (post-survey-respondents + max_score)
-- Target: pntanahf_web-cms (phpMyAdmin → SQL tab → paste whole file → Go)
--
-- Brings the database from the 2026-09-10 16:13 dump state to the current
-- master schema. Every section is guarded on information_schema, so the
-- file is safe to run regardless of whether the earlier
-- delta-2026-09-10-prod-sync.sql was applied:
--
--   1. audit_logs        table (IF NOT EXISTS — skipped when present)
--   2. survey respondent columns + max_score (guarded per-column adds)
--   3. index effects of migrations 51/52/55 (guarded per-index adds)
--   4. fulltext index drops of migration 53 (guarded per-index drops)
--   5. migration 54 cleanup: collections_slug_index drop, visitor_stats
--      de-dup + date_key generated column + new unique (all guarded)
--   6. migrations rows 50–57 re-inserted (INSERT IGNORE — artisan will
--      then treat every effect above as applied)
--
-- Conventions matched to this database: signed bigint ids (UNSIGNED repo
-- shapes caused MySQL #3780 on this DB's users FK).
--
-- Run ONCE. Re-running is harmless: guarded statements re-report as
-- skipped/duplicate and change nothing.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 1. audit_logs (missing in the 2026-09-10 dump; covers migration 14 + 50)
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint DEFAULT NULL,
  `action_type` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `module` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `record_type` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `record_id` bigint DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `changes_json` json DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `audit_logs_user_id_foreign` (`user_id`),
  KEY `audit_logs_module_action_type_index` (`module`,`action_type`),
  KEY `audit_logs_created_at_index` (`created_at`),
  CONSTRAINT `audit_logs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── 2. survey respondent columns (2026-09-12_000001) ─────────────────────
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'respondents_total');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `respondents_total` int UNSIGNED NULL AFTER `summary`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'respondents_male');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `respondents_male` int UNSIGNED NULL AFTER `respondents_total`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'respondents_female');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `respondents_female` int UNSIGNED NULL AFTER `respondents_male`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_tidak_sekolah');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_tidak_sekolah` int UNSIGNED NULL AFTER `respondents_female`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_sd');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_sd` int UNSIGNED NULL AFTER `edu_tidak_sekolah`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_smp');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_smp` int UNSIGNED NULL AFTER `edu_sd`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_sma_smk');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_sma_smk` int UNSIGNED NULL AFTER `edu_smp`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_d1');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_d1` int UNSIGNED NULL AFTER `edu_sma_smk`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_d2');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_d2` int UNSIGNED NULL AFTER `edu_d1`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_d3');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_d3` int UNSIGNED NULL AFTER `edu_d2`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_d4');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_d4` int UNSIGNED NULL AFTER `edu_d3`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_s1');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_s1` int UNSIGNED NULL AFTER `edu_d4`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_s2');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_s2` int UNSIGNED NULL AFTER `edu_s1`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'edu_s3');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `edu_s3` int UNSIGNED NULL AFTER `edu_s2`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 3. surveys.max_score (2026-09-12_000002) ──────────────────────────────
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveys' AND COLUMN_NAME = 'max_score');
SET @sql := IF(@col = 0,
  'ALTER TABLE `surveys` ADD COLUMN `max_score` decimal(6,2) NULL AFTER `score`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 4. taxonomy pivot lookup indexes (migration 51) ───────────────────────
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'post_category' AND INDEX_NAME = 'post_category_category_id_index');
SET @sql := IF(@idx = 0,
  'ALTER TABLE `post_category` ADD KEY `post_category_category_id_index` (`category_id`)',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'post_tag' AND INDEX_NAME = 'post_tag_tag_id_index');
SET @sql := IF(@idx = 0,
  'ALTER TABLE `post_tag` ADD KEY `post_tag_tag_id_index` (`tag_id`)',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 5. sipp schedule index (migration 52) ─────────────────────────────────
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sipp_schedules' AND INDEX_NAME = 'sipp_schedules_is_active_hearing_date_index');
SET @sql := IF(@idx = 0,
  'ALTER TABLE `sipp_schedules` ADD KEY `sipp_schedules_is_active_hearing_date_index` (`is_active`,`hearing_date`)',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 6. fulltext drops (migration 53) — no-op when already absent ─────────
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND INDEX_NAME = 'posts_search_fulltext');
SET @sql := IF(@idx > 0,
  'ALTER TABLE `posts` DROP INDEX `posts_search_fulltext`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'applications' AND INDEX_NAME = 'applications_search_fulltext');
SET @sql := IF(@idx > 0,
  'ALTER TABLE `applications` DROP INDEX `applications_search_fulltext`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 7. migration 54 cleanup ───────────────────────────────────────────────
-- 7a. drop the redundant plain slug index on collections (unique stays)
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'collections' AND INDEX_NAME = 'collections_slug_index');
SET @sql := IF(@idx > 0,
  'ALTER TABLE `collections` DROP INDEX `collections_slug_index`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- 7b. de-duplicate visitor_stats (lowest id kept per date+type; NULL dates
--     count as 1970-01-01) BEFORE the generated-key unique is added
DELETE v1 FROM visitor_stats AS v1
JOIN visitor_stats AS v2
  ON IFNULL(v2.date, '1970-01-01') = IFNULL(v1.date, '1970-01-01')
 AND v2.type = v1.type
 AND v2.id < v1.id;

-- 7c. drop the old NULL-blind unique
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_stats' AND INDEX_NAME = 'visitor_stats_date_type_unique');
SET @sql := IF(@idx > 0,
  'ALTER TABLE `visitor_stats` DROP INDEX `visitor_stats_date_type_unique`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- 7d. add the generated key column
SET @col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_stats' AND COLUMN_NAME = 'date_key');
SET @sql := IF(@col = 0,
  'ALTER TABLE `visitor_stats` ADD COLUMN `date_key` date GENERATED ALWAYS AS (IFNULL(`date`, _utf8mb4''1970-01-01'')) VIRTUAL',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- 7e. add the new unique
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_stats' AND INDEX_NAME = 'visitor_stats_date_key_type_unique');
SET @sql := IF(@idx = 0,
  'ALTER TABLE `visitor_stats` ADD UNIQUE KEY `visitor_stats_date_key_type_unique` (`date_key`,`type`)',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 8. posts composite sort index (migration 55) ──────────────────────────
SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND INDEX_NAME = 'posts_type_status_published_idx');
SET @sql := IF(@idx = 0,
  'ALTER TABLE `posts` ADD KEY `posts_type_status_published_idx` (`post_type`,`status`,`published_at`)',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @idx := (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND INDEX_NAME = 'posts_post_type_status_index');
SET @sql := IF(@idx > 0,
  'ALTER TABLE `posts` DROP INDEX `posts_post_type_status_index`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 9. record migrations 50–57 as applied (INSERT IGNORE = idempotent) ───
INSERT IGNORE INTO `migrations` (`id`, `migration`, `batch`) VALUES
  (50, '2026_08_15_000001_add_created_at_index_to_audit_logs_table', 1),
  (51, '2026_08_15_000001_add_taxonomy_pivot_indexes', 1),
  (52, '2026_08_15_000002_add_sipp_schedules_active_date_index', 1),
  (53, '2026_08_15_000002_drop_fulltext_search_indexes', 1),
  (54, '2026_08_15_000003_schema_cleanup', 1),
  (55, '2026_08_21_000001_add_published_at_to_posts_post_type_status_index', 1),
  (56, '2026_09_12_000001_add_respondent_fields_to_surveys_table', 1),
  (57, '2026_09_12_000002_add_max_score_to_surveys_table', 1);

-- ── Done. Verify: ─────────────────────────────────────────────────────────
--   SELECT COUNT(*) FROM migrations;                      -- expect 57
--   SHOW TABLES LIKE 'audit_logs';                        -- expect 1 row
--   SHOW COLUMNS FROM surveys LIKE 'max_score';           -- expect 1 row
