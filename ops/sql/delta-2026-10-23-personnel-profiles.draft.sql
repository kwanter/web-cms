-- DRAFT: NOT AUTHORIZED FOR PRODUCTION IMPORT.
-- Target confirmed by operator: MySQL 8.0.46, pntanahf_web-cms.
-- CREATE TABLE copied from the MySQL 8 migration-generated schema at
-- schema-v1.22.3-personnel-profiles-46f5a6b1.sql (only database qualification added).
-- Targeted runtime validation passed on isolated MySQL 8.0.46 (2026-10-23).
-- Verified: DDL/indexes, single active Role Model, multiple change agents,
-- invalid-category rejection, Unicode round-trip, repeat-import refusal, and
-- unchanged signed-ID SIPP/migration fixtures. Test container was auto-removed.
-- Full release deployment and execution on cPanel remain unverified.
-- Application requires a verified backup and staging validation, then separate
-- operator approval. Pause competing deployments/migrations during application.
-- Verify the intended host/account before import (SELECT @@hostname, DATABASE()).
-- Never use mysql --force or continue after any CREATE error; a trailing SHOW
-- could display an old table and must not be mistaken for successful creation.
-- Stop if personnel_profiles already exists; do not replace it or ignore errors.
-- This file does not repair SIPP data, install its unique index, or write any
-- migration ledger entry. Migration ledger recording is a separate reviewed step
-- AFTER actual schema verification; do not mark either migration applied early.
-- A signed existing CMS/migrations ID does not require a signed ID here:
-- personnel_profiles has its own primary key and no foreign keys to those tables.
-- MySQL DDL commits implicitly; this CREATE is not transactionally reversible.
-- Re-running against an existing table must fail, not overwrite existing data.

CREATE TABLE `pntanahf_web-cms`.`personnel_profiles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `category` enum('role_model','change_agent') COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `position` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `period` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `photo_path` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sort_order` int unsigned NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '0',
  `active_role_model` tinyint unsigned GENERATED ALWAYS AS ((case when ((`category` = _utf8mb4'role_model') and (`is_active` = 1)) then 1 else NULL end)) VIRTUAL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `personnel_profiles_active_role_model_unique` (`active_role_model`),
  KEY `personnel_profiles_is_active_sort_order_index` (`is_active`,`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SHOW CREATE TABLE `pntanahf_web-cms`.`personnel_profiles`;
