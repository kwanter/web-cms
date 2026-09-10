-- ─────────────────────────────────────────────────────────────────────────
-- Delta fix 2026-09-10: create the missing `audit_logs` table
-- Target: pntanahf_web-cms (production, via phpMyAdmin → SQL tab)
--
-- Why: the production database records migration #14
-- (2026_03_13_015943_create_audit_logs_table) as applied, but the table
-- itself does not exist (verified against the 2026-09-10 phpMyAdmin dump).
-- Because the migrations row is already present, `php artisan migrate` will
-- never create it — the admin Audit Logs page and the ops:prune-audit-logs
-- cron fail until this table exists.
--
-- Type note: this database's `users.id` is SIGNED bigint (phpMyAdmin-import
-- legacy), while the repo schema uses UNSIGNED. MySQL foreign keys require
-- exact type match — a signed user_id against unsigned users.id is what
-- produced error #3780 on the full-schema import. This statement types
-- user_id as SIGNED bigint to match THIS database.
--
-- Safe to run once: if the table already exists the statement fails with
-- #1050 and changes nothing.
-- ─────────────────────────────────────────────────────────────────────────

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
