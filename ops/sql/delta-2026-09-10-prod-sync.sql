-- ─────────────────────────────────────────────────────────────────────────
-- Web CMS production database sync — delta pack 2026-09-10
-- Target: pntanahf_web-cms (phpMyAdmin → SQL tab → paste whole file → Go)
--
-- Brings the production database to the exact v1.10.0 shape. Diffed against
-- the operator's dump `pntanahf_web-cms-3.sql` (2026-09-10 16:13):
--
--   1. audit_logs          table missing entirely (its migration row was
--                          already recorded, so artisan never re-creates it)
--   2. post_category       missing category_id index            (migration 51)
--   3. post_tag            missing tag_id index                 (migration 51)
--   4. sipp_schedules      missing (is_active, hearing_date) ix (migration 52)
--   5. fulltext indexes    already absent — migration 53 no-op  (nothing run)
--   6. collections         redundant collections_slug_index still present,
--                          visitor_stats missing date_key virtual column +
--                          new unique                           (migration 54)
--   7. posts               old posts_post_type_status_index still present,
--                          posts_type_status_published_idx missing(migration 55)
--   8. migrations          rows 50–55 absent — re-inserted at the end so
--                          `php artisan migrate` records the state correctly
--
-- Conventions matched to THIS database: signed bigint ids and SIGNED
-- user_id (the repo schema's UNSIGNED is what caused MySQL #3780).
--
-- Run ONCE. Every statement is expected to succeed on the first run; if the
-- file is re-run, index/CREATE statements will report duplicates — that is
-- harmless but do not retry blindly. Data changes: the visitor_stats
-- deduplicate in section 5 deletes only exact-duplicate rows (lowest id kept),
-- which the original UNIQUE(date, type) constraint allowed as NULL-date rows.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 1. audit_logs (covers migration 14 effect + 50's created_at index) ──
CREATE TABLE `audit_logs` (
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

-- ── 2. migration 51: taxonomy pivot lookup indexes ───────────────────────
ALTER TABLE `post_category`
  ADD KEY `post_category_category_id_index` (`category_id`);

ALTER TABLE `post_tag`
  ADD KEY `post_tag_tag_id_index` (`tag_id`);

-- ── 3. migration 52: public jadwal-sidang query index ────────────────────
ALTER TABLE `sipp_schedules`
  ADD KEY `sipp_schedules_is_active_hearing_date_index` (`is_active`,`hearing_date`);

-- ── 4. migration 53: no statement needed — no FULLTEXT indexes exist ─────

-- ── 5. migration 54: schema cleanup ──────────────────────────────────────
-- 5a. de-duplicate visitor_stats (keeps lowest id per date+type) BEFORE the
--     generated-column unique is added; NULL dates count as 1970-01-01.
DELETE v1 FROM visitor_stats AS v1
JOIN visitor_stats AS v2
  ON IFNULL(v2.date, '1970-01-01') = IFNULL(v1.date, '1970-01-01')
 AND v2.type = v1.type
 AND v2.id < v1.id;

-- 5b. drop the redundant plain index on collections.slug (unique stays)
ALTER TABLE `collections`
  DROP INDEX `collections_slug_index`;

-- 5c. swap the NULL-blind unique for the generated-key unique
ALTER TABLE `visitor_stats`
  DROP INDEX `visitor_stats_date_type_unique`;

ALTER TABLE `visitor_stats`
  ADD COLUMN `date_key` date GENERATED ALWAYS AS (IFNULL(`date`, '1970-01-01')) VIRTUAL;

ALTER TABLE `visitor_stats`
  ADD UNIQUE KEY `visitor_stats_date_key_type_unique` (`date_key`,`type`);

-- ── 6. migration 55: cover the public post listing sort ──────────────────
ALTER TABLE `posts`
  ADD KEY `posts_type_status_published_idx` (`post_type`,`status`,`published_at`);

ALTER TABLE `posts`
  DROP INDEX `posts_post_type_status_index`;

-- ── 7. record migrations 50–55 as applied (artisan will then skip them) ──
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES
(50, '2026_08_15_000001_add_created_at_index_to_audit_logs_table', 1),
(51, '2026_08_15_000001_add_taxonomy_pivot_indexes', 1),
(52, '2026_08_15_000002_add_sipp_schedules_active_date_index', 1),
(53, '2026_08_15_000002_drop_fulltext_search_indexes', 1),
(54, '2026_08_15_000003_schema_cleanup', 1),
(55, '2026_08_21_000001_add_published_at_to_posts_post_type_status_index', 1);
