-- PN Tanah Grogot CMS — Database Export
-- Target: MySQL 8.0+
-- Import via phpMyAdmin > Import > Choose File
-- Includes schema + indexes + defaults + seed data

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = '';

-- ------------------------------------------------------------
-- Table: applications
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `applications`;
CREATE TABLE `applications` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL,
  `description` LONGTEXT NULL,
  `url_link` VARCHAR(255) NOT NULL,
  `icon_path` VARCHAR(255) NULL,
  `banner_path` VARCHAR(255) NULL,
  `disk` VARCHAR(255) NOT NULL DEFAULT 'public',
  `category` VARCHAR(255) NOT NULL DEFAULT 'layanan',
  `location` VARCHAR(255) NOT NULL DEFAULT 'homepage',
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `applications_slug_unique` (`slug`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `applications` (`id`, `name`, `slug`, `description`, `url_link`, `icon_path`, `banner_path`, `disk`, `category`, `location`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (1, 'PTSP Online', 'ptsp-online', 'Aplikasi dan layanan digital resmi.', 'https://example.com/ptsp-online', NULL, NULL, 'public', 'layanan', 'homepage', 1, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `applications` (`id`, `name`, `slug`, `description`, `url_link`, `icon_path`, `banner_path`, `disk`, `category`, `location`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (2, 'e-Court & e-Litigasi', 'e-court-e-litigasi', 'Aplikasi dan layanan digital resmi.', 'https://example.com/e-court-e-litigasi', NULL, NULL, 'public', 'mahkamah_agung', 'homepage', 2, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `applications` (`id`, `name`, `slug`, `description`, `url_link`, `icon_path`, `banner_path`, `disk`, `category`, `location`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (3, 'Jadwal Sidang', 'jadwal-sidang', 'Aplikasi dan layanan digital resmi.', 'https://example.com/jadwal-sidang', NULL, NULL, 'public', 'pn', 'sidebar', 3, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');

-- ------------------------------------------------------------
-- Table: audit_logs
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `audit_logs`;
CREATE TABLE `audit_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT NULL,
  `action_type` VARCHAR(255) NOT NULL,
  `module` VARCHAR(255) NOT NULL,
  `record_type` VARCHAR(255) NULL,
  `record_id` BIGINT NULL,
  `ip_address` VARCHAR(45) NULL,
  `user_agent` LONGTEXT NULL,
  `changes_json` LONGTEXT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  INDEX `audit_logs_module_action_type_index` (`module`, `action_type`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: cache
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `cache`;
CREATE TABLE `cache` (
  `key` VARCHAR(255) NOT NULL,
  `value` LONGTEXT NOT NULL,
  `expiration` BIGINT NOT NULL,
  INDEX `cache_expiration_index` (`expiration`),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: cache_locks
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `cache_locks`;
CREATE TABLE `cache_locks` (
  `key` VARCHAR(255) NOT NULL,
  `owner` VARCHAR(255) NOT NULL,
  `expiration` BIGINT NOT NULL,
  INDEX `cache_locks_expiration_index` (`expiration`),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: case_statistics
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `case_statistics`;
CREATE TABLE `case_statistics` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `period` VARCHAR(255) NOT NULL,
  `case_type` VARCHAR(255) NOT NULL,
  `classification` VARCHAR(255) NOT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  `sisa_bulan_lalu` BIGINT NOT NULL DEFAULT 0,
  `perkara_masuk` BIGINT NOT NULL DEFAULT 0,
  `putus` BIGINT NOT NULL DEFAULT 0,
  `minutasi` BIGINT NOT NULL DEFAULT 0,
  `belum_minutasi` BIGINT NOT NULL DEFAULT 0,
  `sisa` BIGINT NOT NULL DEFAULT 0,
  UNIQUE KEY `case_stats_unique` (`period`, `case_type`, `classification`),
  INDEX `case_statistics_period_case_type_index` (`period`, `case_type`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (1, '2026-03', 'pidana', 'Pidana Biasa', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 10, 3, 9, 7, 2, 4);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (2, '2026-03', 'pidana', 'Pidana Singkat', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 0, 0, 0, 0, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (3, '2026-03', 'pidana', 'Pidana Cepat', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 0, 0, 0, 0, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (4, '2026-03', 'pidana', 'Perkara Lalu-Lintas', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 5, 0, 5, 5, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (5, '2026-03', 'pidana', 'Tindak Pidana Korupsi', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 0, 0, 0, 0, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (6, '2026-03', 'pidana', 'Pidana Anak', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 2, 1, 2, 2, 0, 1);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (7, '2026-03', 'pidana', 'Pidana Praperadilan', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 1, 0, 1, 1, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (8, '2026-03', 'pidana', 'Permohonan Restitusi', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 0, 0, 0, 0, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (9, '2026-03', 'pidana', 'Permohonan Kompensasi', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 0, 0, 0, 0, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (10, '2026-03', 'perdata', 'Gugatan', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 12, 2, 5, 5, 0, 7);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (11, '2026-03', 'perdata', 'Permohonan', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 3, 0, 3, 3, 0, 0);
INSERT INTO `case_statistics` (`id`, `period`, `case_type`, `classification`, `created_at`, `updated_at`, `sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`) VALUES (12, '2026-03', 'perdata', 'Gugatan Sederhana', '2026-08-13 09:24:29', '2026-08-13 09:24:29', 2, 0, 2, 2, 0, 0);

-- ------------------------------------------------------------
-- Table: categories
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `categories`;
CREATE TABLE `categories` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `categories_slug_unique` (`slug`),
  UNIQUE KEY `categories_name_unique` (`name`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: collection_media
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `collection_media`;
CREATE TABLE `collection_media` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `collection_id` BIGINT NOT NULL,
  `media_file_id` BIGINT NOT NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `added_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `collection_media_media_file_id_index` (`media_file_id`),
  INDEX `collection_media_collection_id_sort_order_index` (`collection_id`, `sort_order`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: collections
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `collections`;
CREATE TABLE `collections` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL,
  `description` LONGTEXT NULL,
  `created_by` BIGINT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `collections_slug_unique` (`slug`),
  INDEX `collections_created_by_index` (`created_by`),
  INDEX `collections_slug_index` (`slug`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: failed_jobs
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `failed_jobs`;
CREATE TABLE `failed_jobs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `uuid` VARCHAR(255) NOT NULL,
  `connection` LONGTEXT NOT NULL,
  `queue` LONGTEXT NOT NULL,
  `payload` LONGTEXT NOT NULL,
  `exception` LONGTEXT NOT NULL,
  `failed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `failed_jobs_uuid_unique` (`uuid`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: gallery_items
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `gallery_items`;
CREATE TABLE `gallery_items` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `media_type` VARCHAR(255) NOT NULL DEFAULT 'image',
  `file_path` VARCHAR(255) NULL,
  `disk` VARCHAR(255) NOT NULL DEFAULT 'public',
  `thumbnail_path` VARCHAR(255) NULL,
  `embed_url` VARCHAR(255) NULL,
  `source_post_id` BIGINT NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `published_at` DATETIME NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  `media_file_id` BIGINT NULL,
  `deleted_at` DATETIME NULL,
  `trash_expires_at` DATETIME NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: import_mappings
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `import_mappings`;
CREATE TABLE `import_mappings` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `import_run_id` BIGINT NULL,
  `source_type` VARCHAR(255) NOT NULL,
  `source_id` VARCHAR(255) NOT NULL,
  `entity_type` VARCHAR(255) NOT NULL,
  `entity_id` BIGINT NULL,
  `checksum` VARCHAR(255) NULL,
  `meta_json` LONGTEXT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `import_mappings_source_type_source_id_entity_type_unique` (`source_type`, `source_id`, `entity_type`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: import_runs
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `import_runs`;
CREATE TABLE `import_runs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `source_type` VARCHAR(255) NOT NULL,
  `source_path` VARCHAR(255) NOT NULL,
  `status` VARCHAR(255) NOT NULL,
  `imported_count` BIGINT NOT NULL DEFAULT 0,
  `skipped_count` BIGINT NOT NULL DEFAULT 0,
  `failed_count` BIGINT NOT NULL DEFAULT 0,
  `started_at` DATETIME NULL,
  `finished_at` DATETIME NULL,
  `error_message` LONGTEXT NULL,
  `meta_json` LONGTEXT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: integration_runs
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `integration_runs`;
CREATE TABLE `integration_runs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `integration_name` VARCHAR(255) NOT NULL,
  `source` VARCHAR(255) NULL,
  `status` VARCHAR(255) NOT NULL,
  `items_synced` BIGINT NOT NULL DEFAULT 0,
  `started_at` DATETIME NULL,
  `finished_at` DATETIME NULL,
  `error_message` LONGTEXT NULL,
  `meta_json` LONGTEXT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `integration_runs` (`id`, `integration_name`, `source`, `status`, `items_synced`, `started_at`, `finished_at`, `error_message`, `meta_json`, `created_at`, `updated_at`) VALUES (1, 'rss', 'rss', 'success', 2, '2026-08-13 08:24:29', '2026-08-13 08:54:29', NULL, NULL, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `integration_runs` (`id`, `integration_name`, `source`, `status`, `items_synced`, `started_at`, `finished_at`, `error_message`, `meta_json`, `created_at`, `updated_at`) VALUES (2, 'youtube', 'youtube', 'success', 1, '2026-08-13 08:24:29', '2026-08-13 08:54:29', NULL, NULL, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `integration_runs` (`id`, `integration_name`, `source`, `status`, `items_synced`, `started_at`, `finished_at`, `error_message`, `meta_json`, `created_at`, `updated_at`) VALUES (3, 'sipp', 'sipp', 'success', 2, '2026-08-13 08:24:29', '2026-08-13 08:54:29', NULL, NULL, '2026-08-13 09:24:29', '2026-08-13 09:24:29');

-- ------------------------------------------------------------
-- Table: job_batches
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `job_batches`;
CREATE TABLE `job_batches` (
  `id` VARCHAR(255) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `total_jobs` BIGINT NOT NULL,
  `pending_jobs` BIGINT NOT NULL,
  `failed_jobs` BIGINT NOT NULL,
  `failed_job_ids` LONGTEXT NOT NULL,
  `options` LONGTEXT NULL,
  `cancelled_at` BIGINT NULL,
  `created_at` BIGINT NOT NULL,
  `finished_at` BIGINT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: jobs
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `jobs`;
CREATE TABLE `jobs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `queue` VARCHAR(255) NOT NULL,
  `payload` LONGTEXT NOT NULL,
  `attempts` BIGINT NOT NULL,
  `reserved_at` BIGINT NULL,
  `available_at` BIGINT NOT NULL,
  `created_at` BIGINT NOT NULL,
  INDEX `jobs_queue_reserved_at_available_at_index` (`queue`, `reserved_at`, `available_at`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: media_files
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `media_files`;
CREATE TABLE `media_files` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `filename` VARCHAR(255) NOT NULL,
  `original_name` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(255) NOT NULL,
  `size` BIGINT NOT NULL,
  `disk` VARCHAR(20) NOT NULL DEFAULT 'public',
  `path` VARCHAR(255) NOT NULL,
  `uploaded_by` BIGINT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  `alt_text` VARCHAR(255) NULL,
  `description` LONGTEXT NULL,
  `is_favorite` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL,
  `trash_expires_at` DATETIME NULL,
  INDEX `media_files_mime_type_deleted_at_index` (`mime_type`, `deleted_at`),
  INDEX `media_files_is_favorite_index` (`is_favorite`),
  INDEX `media_files_deleted_at_index` (`deleted_at`),
  INDEX `media_files_uploaded_by_index` (`uploaded_by`),
  INDEX `media_files_mime_type_index` (`mime_type`),
  INDEX `media_files_disk_path_index` (`disk`, `path`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: menus
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `menus`;
CREATE TABLE `menus` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `parent_id` BIGINT NULL,
  `label` VARCHAR(255) NOT NULL,
  `url` VARCHAR(255) NOT NULL,
  `target` VARCHAR(255) NOT NULL DEFAULT '_self',
  `menu_location` VARCHAR(255) NOT NULL DEFAULT 'header',
  `link_type` VARCHAR(255) NOT NULL DEFAULT 'route',
  `route_name` VARCHAR(255) NULL,
  `linked_post_id` BIGINT NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `menus` (`id`, `parent_id`, `label`, `url`, `target`, `menu_location`, `link_type`, `route_name`, `linked_post_id`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (1, NULL, 'Beranda', '/', '_self', 'header', 'route', NULL, NULL, 1, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `menus` (`id`, `parent_id`, `label`, `url`, `target`, `menu_location`, `link_type`, `route_name`, `linked_post_id`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (2, NULL, 'Tentang Pengadilan', '/halaman/profil-layanan', '_self', 'header', 'page', NULL, 6, 2, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `menus` (`id`, `parent_id`, `label`, `url`, `target`, `menu_location`, `link_type`, `route_name`, `linked_post_id`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (3, NULL, 'Pengantar Ketua', '/halaman/pengantar-ketua', '_self', 'header', 'page', NULL, 1, 3, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `menus` (`id`, `parent_id`, `label`, `url`, `target`, `menu_location`, `link_type`, `route_name`, `linked_post_id`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (4, NULL, 'Publikasi', '/berita', '_self', 'header', 'route', NULL, NULL, 4, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `menus` (`id`, `parent_id`, `label`, `url`, `target`, `menu_location`, `link_type`, `route_name`, `linked_post_id`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (5, 4, 'Berita', '/berita', '_self', 'header', 'route', NULL, NULL, 1, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `menus` (`id`, `parent_id`, `label`, `url`, `target`, `menu_location`, `link_type`, `route_name`, `linked_post_id`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (6, 4, 'Pengumuman', '/pengumuman', '_self', 'header', 'route', NULL, NULL, 2, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `menus` (`id`, `parent_id`, `label`, `url`, `target`, `menu_location`, `link_type`, `route_name`, `linked_post_id`, `sort_order`, `is_active`, `created_at`, `updated_at`) VALUES (7, NULL, 'Hubungi Kami', '/hubungi-kami', '_self', 'footer', 'route', NULL, NULL, 1, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');

-- ------------------------------------------------------------
-- Table: migrations
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `migrations`;
CREATE TABLE `migrations` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `migration` VARCHAR(255) NOT NULL,
  `batch` BIGINT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (1, '0001_01_01_000000_create_users_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (2, '0001_01_01_000001_create_cache_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (3, '0001_01_01_000002_create_jobs_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (4, '2026_03_13_015940_create_posts_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (5, '2026_03_13_015941_create_applications_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (6, '2026_03_13_015941_create_gallery_items_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (7, '2026_03_13_015941_create_menus_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (8, '2026_03_13_015941_create_post_media_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (9, '2026_03_13_015942_create_case_statistics_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (10, '2026_03_13_015942_create_settings_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (11, '2026_03_13_015942_create_surveys_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (12, '2026_03_13_015942_create_visitor_events_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (13, '2026_03_13_015942_create_visitor_stats_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (14, '2026_03_13_015943_create_audit_logs_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (15, '2026_03_13_120000_create_rss_items_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (16, '2026_03_13_120100_create_youtube_items_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (17, '2026_03_13_120200_create_sipp_schedules_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (18, '2026_03_13_120300_create_integration_runs_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (19, '2026_03_13_120400_create_import_runs_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (20, '2026_03_13_120500_create_import_mappings_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (21, '2026_03_30_100000_add_fulltext_indexes', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (22, '2026_04_02_062143_create_personal_access_tokens_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (23, '2026_04_07_000000_add_is_active_to_users_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (24, '2026_04_08_145631_expand_rss_item_url_columns', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (25, '2026_04_10_013146_expand_case_statistics_table_add_sipp_fields', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (26, '2026_04_11_142513_add_sync_to_gallery_to_post_media_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (27, '2026_04_15_000000_consolidate_post_media_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (28, '2026_04_16_010723_update_post_media_table_add_attachment_media_type', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (29, '2026_04_18_000924_add_is_temporary_to_posts_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (30, '2026_04_19_000001_create_media_files_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (31, '2026_04_19_000002_create_collections_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (32, '2026_04_19_123954_create_collection_media_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (33, '2026_04_19_124446_add_metadata_to_media_files_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (34, '2026_04_20_000001_add_media_items_to_posts_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (35, '2026_04_21_065300_restore_sync_to_gallery_to_post_media', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (36, '2026_04_21_071503_add_sort_order_to_post_media', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (37, '2026_04_26_000000_add_media_file_id_and_soft_deletes_to_gallery_items_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (38, '2026_05_18_000001_create_system_updates_table', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (39, '2026_05_19_015131_seed_maklumat_image_settings', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (40, '2026_05_19_020459_seed_ketua_greeting_settings', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (41, '2026_05_19_023253_normalize_ketua_greeting_widget_defaults', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (42, '2026_05_19_081600_add_accessibility_tts_settings', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (43, '2026_05_19_140133_seed_pengantar_ketua_page', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (44, '2026_06_21_062217_add_yearly_to_visitor_stats_type', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (45, '2026_06_21_084235_add_categories_tags_json_to_posts', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (46, '2026_07_07_140239_add_last_seen_at_and_deactivated_at_to_sipp_schedules', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (47, '2026_08_12_000001_create_taxonomy_tables', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (48, '2026_08_12_000002_backfill_taxonomy_from_post_json', 1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (49, '2026_08_12_000003_drop_taxonomy_json_columns', 1);

-- ------------------------------------------------------------
-- Table: password_reset_tokens
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `password_reset_tokens`;
CREATE TABLE `password_reset_tokens` (
  `nip` VARCHAR(255) NOT NULL,
  `token` VARCHAR(255) NOT NULL,
  `created_at` DATETIME NULL,
  PRIMARY KEY (`nip`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: personal_access_tokens
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `personal_access_tokens`;
CREATE TABLE `personal_access_tokens` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `tokenable_type` VARCHAR(255) NOT NULL,
  `tokenable_id` BIGINT NOT NULL,
  `name` LONGTEXT NOT NULL,
  `token` VARCHAR(64) NOT NULL,
  `abilities` LONGTEXT NULL,
  `last_used_at` DATETIME NULL,
  `expires_at` DATETIME NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  INDEX `personal_access_tokens_expires_at_index` (`expires_at`),
  UNIQUE KEY `personal_access_tokens_token_unique` (`token`),
  INDEX `personal_access_tokens_tokenable_type_tokenable_id_index` (`tokenable_type`, `tokenable_id`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: post_category
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `post_category`;
CREATE TABLE `post_category` (
  `post_id` BIGINT NOT NULL,
  `category_id` BIGINT NOT NULL,
  PRIMARY KEY (`post_id`, `category_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: post_media
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `post_media`;
CREATE TABLE `post_media` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `post_id` BIGINT NOT NULL,
  `media_type` VARCHAR(255) NOT NULL DEFAULT 'image',
  `original_name` VARCHAR(255) NULL,
  `title` VARCHAR(255) NULL,
  `file_path` VARCHAR(255) NULL,
  `disk` VARCHAR(255) NOT NULL DEFAULT 'public',
  `embed_url` VARCHAR(255) NULL,
  `caption` VARCHAR(255) NULL,
  `alt_text` VARCHAR(255) NULL,
  `mime_type` VARCHAR(255) NULL,
  `size` BIGINT NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  `sync_to_gallery` TINYINT(1) NOT NULL DEFAULT 1,
  `metadata` LONGTEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `post_media` (`id`, `post_id`, `media_type`, `original_name`, `title`, `file_path`, `disk`, `embed_url`, `caption`, `alt_text`, `mime_type`, `size`, `sort_order`, `created_at`, `updated_at`, `sync_to_gallery`, `metadata`, `is_active`) VALUES (1, 7, 'image', NULL, NULL, 'seed/gallery/ruang-layanan.jpg', 'public', NULL, NULL, NULL, 'image/jpeg', 102400, 0, '2026-08-13 09:24:29', '2026-08-13 09:24:29', 1, NULL, 1);

-- ------------------------------------------------------------
-- Table: post_tag
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `post_tag`;
CREATE TABLE `post_tag` (
  `post_id` BIGINT NOT NULL,
  `tag_id` BIGINT NOT NULL,
  PRIMARY KEY (`post_id`, `tag_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: posts
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `posts`;
CREATE TABLE `posts` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL,
  `excerpt` VARCHAR(500) NULL,
  `content` LONGTEXT NULL,
  `post_type` VARCHAR(255) NOT NULL DEFAULT 'post',
  `type_category` VARCHAR(255) NULL,
  `status` VARCHAR(255) NOT NULL DEFAULT 'draft',
  `author_id` BIGINT NULL,
  `featured_image_path` VARCHAR(255) NULL,
  `featured_image_disk` VARCHAR(255) NOT NULL DEFAULT 'public',
  `video_url` VARCHAR(255) NULL,
  `sync_to_gallery` TINYINT(1) NOT NULL DEFAULT 0,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `seo_title` VARCHAR(255) NULL,
  `seo_description` VARCHAR(500) NULL,
  `published_at` DATETIME NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  `deleted_at` DATETIME NULL,
  `is_temporary` TINYINT(1) NOT NULL DEFAULT 0,
  `temp_expires_at` DATETIME NULL,
  `media_items` LONGTEXT NULL,
  INDEX `posts_is_temporary_index` (`is_temporary`),
  UNIQUE KEY `posts_slug_unique` (`slug`),
  INDEX `posts_type_category_status_index` (`type_category`, `status`),
  INDEX `posts_post_type_status_index` (`post_type`, `status`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `posts` (`id`, `title`, `slug`, `excerpt`, `content`, `post_type`, `type_category`, `status`, `author_id`, `featured_image_path`, `featured_image_disk`, `video_url`, `sync_to_gallery`, `is_featured`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`, `deleted_at`, `is_temporary`, `temp_expires_at`, `media_items`) VALUES (1, 'Pengantar Ketua Pengadilan Negeri Tanah Grogot', 'pengantar-ketua', 'Sambutan resmi Ketua Pengadilan Negeri Tanah Grogot mengenai komitmen pelayanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.', '<p>Assalamu''alaikum warahmatullahi wabarakatuh.</p>
<p>Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Website ini kami hadirkan sebagai sarana informasi dan layanan publik yang terbuka, akuntabel, serta mudah diakses oleh masyarakat.</p>
<p>Pengadilan Negeri Tanah Grogot berkomitmen memberikan pelayanan peradilan yang profesional, transparan, berintegritas, dan berorientasi pada kebutuhan pencari keadilan.</p>
<p>Melalui kanal ini, masyarakat dapat memperoleh informasi mengenai layanan pengadilan, publikasi kegiatan, pengumuman, statistik perkara, dan berbagai informasi resmi lainnya.</p>
<p>Kami terus mendorong perbaikan layanan melalui pemanfaatan teknologi informasi serta membuka ruang masukan dari masyarakat demi terwujudnya pelayanan yang semakin baik.</p>
<p>Terima kasih atas kepercayaan dan dukungan seluruh pihak. Semoga website ini memberi manfaat bagi masyarakat dan mendukung keterbukaan informasi peradilan.</p>
<p>Wassalamu''alaikum warahmatullahi wabarakatuh.</p>', 'page', NULL, 'published', 1, NULL, 'public', NULL, 0, 0, NULL, NULL, '2026-08-13 09:24:29', '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, 0, NULL, NULL);
INSERT INTO `posts` (`id`, `title`, `slug`, `excerpt`, `content`, `post_type`, `type_category`, `status`, `author_id`, `featured_image_path`, `featured_image_disk`, `video_url`, `sync_to_gallery`, `is_featured`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`, `deleted_at`, `is_temporary`, `temp_expires_at`, `media_items`) VALUES (2, 'Pelayanan terpadu PN Tanah Grogot semakin ringkas melalui alur digital baru', 'pelayanan-terpadu-pn-tanah-grogot-semakin-ringkas', 'Portal publik dan dashboard CMS merangkum berita, pengumuman, statistik perkara, dan kontak bantuan.', '<p>Pengadilan Negeri Tanah Grogot menata ulang pengalaman publik melalui portal baru.</p>', 'post', 'berita', 'published', 2, NULL, 'public', NULL, 0, 1, NULL, NULL, '2026-08-12 09:24:29', '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, 0, NULL, NULL);
INSERT INTO `posts` (`id`, `title`, `slug`, `excerpt`, `content`, `post_type`, `type_category`, `status`, `author_id`, `featured_image_path`, `featured_image_disk`, `video_url`, `sync_to_gallery`, `is_featured`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`, `deleted_at`, `is_temporary`, `temp_expires_at`, `media_items`) VALUES (3, 'Seleksi penyedia jasa tahun anggaran 2026', 'seleksi-penyedia-jasa-tahun-anggaran-2026', 'Pengumuman resmi terkait seleksi penyedia jasa.', '<p>Pemberitahuan pembaruan kanal pengadaan dan jadwal seleksi.</p>', 'post', 'pengumuman', 'published', 2, NULL, 'public', NULL, 0, 0, NULL, NULL, '2026-08-11 09:24:29', '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, 0, NULL, NULL);
INSERT INTO `posts` (`id`, `title`, `slug`, `excerpt`, `content`, `post_type`, `type_category`, `status`, `author_id`, `featured_image_path`, `featured_image_disk`, `video_url`, `sync_to_gallery`, `is_featured`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`, `deleted_at`, `is_temporary`, `temp_expires_at`, `media_items`) VALUES (4, 'Relaas panggilan sidang perkara 12/Pdt.G/2026/PN.Tgt', 'relaas-panggilan-sidang-12-pdt-g-2026-pn-tgt', 'Panggilan sidang untuk pihak berperkara.', '<p>Dokumen relaas telah diterbitkan dan dapat diunduh.</p>', 'post', 'relaas', 'published', 2, NULL, 'public', NULL, 0, 0, NULL, NULL, '2026-08-10 09:24:29', '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, 0, NULL, NULL);
INSERT INTO `posts` (`id`, `title`, `slug`, `excerpt`, `content`, `post_type`, `type_category`, `status`, `author_id`, `featured_image_path`, `featured_image_disk`, `video_url`, `sync_to_gallery`, `is_featured`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`, `deleted_at`, `is_temporary`, `temp_expires_at`, `media_items`) VALUES (5, 'Jadwal Sidang Terbatas minggu ini', 'jadwal-sidang-terbatas', 'Pengumuman pembatasan jadwal sidang selama seminggu.', '<p>Pengumuman pembatasan jadwal sidang untuk minggu ini.</p>', 'post', 'pengumuman', 'scheduled', 2, NULL, 'public', NULL, 0, 0, NULL, NULL, '2026-08-16 09:24:29', '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, 0, NULL, NULL);
INSERT INTO `posts` (`id`, `title`, `slug`, `excerpt`, `content`, `post_type`, `type_category`, `status`, `author_id`, `featured_image_path`, `featured_image_disk`, `video_url`, `sync_to_gallery`, `is_featured`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`, `deleted_at`, `is_temporary`, `temp_expires_at`, `media_items`) VALUES (6, 'Profil Layanan', 'profil-layanan', 'Ringkasan layanan publik Pengadilan Negeri Tanah Grogot.', '<p>Halaman profil layanan menampilkan visi layanan publik, kontak, dan agenda penting.</p>', 'page', NULL, 'published', 1, NULL, 'public', NULL, 0, 0, NULL, NULL, '2026-08-09 09:24:29', '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, 0, NULL, NULL);
INSERT INTO `posts` (`id`, `title`, `slug`, `excerpt`, `content`, `post_type`, `type_category`, `status`, `author_id`, `featured_image_path`, `featured_image_disk`, `video_url`, `sync_to_gallery`, `is_featured`, `seo_title`, `seo_description`, `published_at`, `created_at`, `updated_at`, `deleted_at`, `is_temporary`, `temp_expires_at`, `media_items`) VALUES (7, 'Dokumentasi kegiatan bulanan', 'dokumentasi-kegiatan-bulanan', 'Dokumentasi kegiatan internal dan layanan publik.', '<p>Galeri kegiatan semester I.</p>', 'post', 'prestasi', 'published', 2, 'seed/gallery/ruang-layanan.jpg', 'public', NULL, 0, 0, NULL, NULL, '2026-08-08 09:24:29', '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, 0, NULL, NULL);

-- ------------------------------------------------------------
-- Table: rss_items
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `rss_items`;
CREATE TABLE `rss_items` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `source_name` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `guid` VARCHAR(500) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `link_url` VARCHAR(500) NOT NULL,
  `summary` LONGTEXT NULL,
  `published_at` DATETIME NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `rss_items_guid_unique` (`guid`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `rss_items` (`id`, `source_name`, `source_url`, `guid`, `title`, `link_url`, `summary`, `published_at`, `is_active`, `created_at`, `updated_at`) VALUES (1, 'Mahkamah Agung', 'https://www.mahkamahagung.go.id/id/feed/berita', 'ma-1', 'Pembaruan kebijakan administrasi peradilan', 'https://www.mahkamahagung.go.id/id/berita/1', 'Ringkasan kebijakan terbaru dari Mahkamah Agung.', '2026-08-13 03:24:29', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `rss_items` (`id`, `source_name`, `source_url`, `guid`, `title`, `link_url`, `summary`, `published_at`, `is_active`, `created_at`, `updated_at`) VALUES (2, 'Badilum', 'https://badilum.mahkamahagung.go.id/feed', 'badilum-1', 'Monitoring integrasi SIPP daerah berjalan stabil', 'https://badilum.mahkamahagung.go.id/post/1', 'Dirjen Badilum merilis pembaruan monitoring integrasi daerah.', '2026-08-12 09:24:29', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');

-- ------------------------------------------------------------
-- Table: sessions
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `sessions`;
CREATE TABLE `sessions` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` BIGINT NULL,
  `ip_address` VARCHAR(45) NULL,
  `user_agent` LONGTEXT NULL,
  `payload` LONGTEXT NOT NULL,
  `last_activity` BIGINT NOT NULL,
  INDEX `sessions_last_activity_index` (`last_activity`),
  INDEX `sessions_user_id_index` (`user_id`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: settings
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `settings`;
CREATE TABLE `settings` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `group` VARCHAR(255) NOT NULL DEFAULT 'general',
  `key` VARCHAR(255) NOT NULL,
  `value` LONGTEXT NULL,
  `is_public` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `settings_key_unique` (`key`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (1, 'general', 'maklumat_publik_image', '/assets/quick-maklumat.jpg', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (2, 'general', 'maklumat_informasi_image', '/assets/quick-informasi-perkara.jpg', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (3, 'general', 'ketua_greeting_enabled', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (4, 'general', 'ketua_greeting_title', 'Pengantar Ketua', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (5, 'general', 'ketua_greeting_subtitle', 'Pengadilan Negeri Tanah Grogot', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (6, 'general', 'ketua_greeting_excerpt', 'Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Melalui kanal ini kami berkomitmen menghadirkan informasi layanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (7, 'general', 'ketua_greeting_name', 'Ketua Pengadilan Negeri Tanah Grogot', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (8, 'general', 'ketua_greeting_role', 'Ketua Pengadilan Negeri Tanah Grogot', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (9, 'general', 'ketua_greeting_image', '', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (10, 'general', 'ketua_greeting_href', '/halaman/pengantar-ketua', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (11, 'accessibility', 'accessibility_enabled', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (12, 'accessibility', 'accessibility_default_font_scale', '1', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (13, 'accessibility', 'accessibility_default_contrast', 'normal', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (14, 'accessibility', 'accessibility_default_motion', 'system', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (15, 'accessibility', 'accessibility_show_skip_links', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (16, 'accessibility', 'accessibility_show_reading_guide', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (17, 'accessibility', 'accessibility_show_focus_mode', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (18, 'accessibility', 'accessibility_show_dyslexia_font', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (19, 'text_to_speech', 'tts_enabled', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (20, 'text_to_speech', 'tts_provider', 'browser', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (21, 'text_to_speech', 'tts_default_voice', '', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (22, 'text_to_speech', 'tts_default_rate', '1', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (23, 'text_to_speech', 'tts_default_pitch', '1', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (24, 'text_to_speech', 'tts_hover_enabled', 'false', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (25, 'text_to_speech', 'tts_hover_delay_ms', '700', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (26, 'text_to_speech', 'tts_selection_enabled', 'true', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (27, 'text_to_speech', 'tts_max_chars', '300', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (28, 'text_to_speech', 'tts_ignore_selectors', '[".accessibility-widget","input","textarea","select","button","[data-no-tts]"]', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (29, 'general', 'site_title', 'Pengadilan Negeri Tanah Grogot', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (30, 'general', 'formal_title', 'Mahkamah Agung Republik Indonesia', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (31, 'general', 'tagline', 'Transparan, akuntabel, dan responsif untuk layanan peradilan publik.', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (32, 'general', 'hero_title', 'Melayani Transparan, Akuntabel, dan Responsif', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (33, 'general', 'phone', 'Telp. (0543) 21012', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (34, 'general', 'email', 'pn.tanahgrogot@gmail.com', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (35, 'general', 'address', 'Jl. Jenderal Sudirman No. 19, Tanah Grogot, Paser, Kalimantan Timur', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (36, 'general', 'service_hours', '08.00 - 16.00 WITA', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (37, 'general', 'office_hours_text', 'Senin - Jumat, 08.00 - 16.00 WITA. Pelayanan PTSP tutup sementara saat istirahat siang.', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (38, 'general', 'service_hours_mon_thu', '08.30 - 16.00 WITA', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (39, 'general', 'break_hours_mon_thu', '12.00 - 13.00 WITA', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (40, 'general', 'service_hours_fri', '08.00 - 16.00 WITA', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (41, 'general', 'break_hours_fri', '12.00 - 13.30 WITA', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (42, 'general', 'sidebar_notes', 'Harap membawa identitas resmi saat datang ke kantor. Informasi mendesak dapat diajukan melalui kanal WhatsApp Humas.', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (43, 'general', 'wa_number', '6281154321012', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (44, 'general', 'active_case_period', '2026-03', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (45, 'general', 'theme_tokens', '{"brand":"#8f4b22","accent":"#d9b26f"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (46, 'general', 'footer_links', '{"Profil Layanan":"/halaman/profil-layanan","Hubungi Kami":"/hubungi-kami"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (47, 'general', 'footer_layanan_links', '{"e-Court":"https://e-court.mahkamahagung.go.id","SIPP":"https://sipp.mahkamahagung.go.id","Komdanas":"https://komdanas.mahlehemahagung.go.id"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (48, 'general', 'footer_aph_links', '{"Kejaksaan Negeri Paser":"https://kejari-paser.kejaksaan.go.id/","Polres Paser":"https://tribratanews.poldakaltim.com/polres/paser/"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (49, 'general', 'footer_contact_items', '{"PTSP":"(0543) 21012 ext. 101","Humas":"humas@pn-tanahgrogot.go.id"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (50, 'general', 'footer_map_embed', '<iframe src="https://www.google.com/maps?q=Tanah%20Grogot&output=embed" loading="lazy"></iframe>', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (51, 'general', 'social_links', '{"instagram":"https://instagram.com/pntanahgrogot","youtube":"https://youtube.com/@pntanahgrogot"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (52, 'general', 'sidebar_links', '{"Jadwal Sidang":"/jadwal-sidang","Survei":"/survei"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (53, 'general', 'survey_form_url', 'https://forms.gle/example-survey', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (54, 'general', 'rss_sources', '{"Mahkamah Agung":"https://rss.pt-yogyakarta.go.id/?maripengumuman","Badilum":"https://rss.pt-yogyakarta.go.id/?badilumpengumuman"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (55, 'general', 'youtube_feed_url', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCxfoRjLZ1v7pFv5bL5arP8Q', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (56, 'general', 'sipp_schedule_url', 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (57, 'general', 'integration_toggles', '{"rss":true,"youtube":true,"sipp":true}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (58, 'accessibility', 'accessibility_defaults', '{"fontScale":"1","contrast":"normal"}', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (59, 'general', 'maintenance_enabled', 'false', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `settings` (`id`, `group`, `key`, `value`, `is_public`, `created_at`, `updated_at`) VALUES (60, 'general', 'maintenance_message', NULL, 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');

-- ------------------------------------------------------------
-- Table: sipp_schedules
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `sipp_schedules`;
CREATE TABLE `sipp_schedules` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `external_id` VARCHAR(255) NOT NULL,
  `hearing_date` DATE NULL,
  `hearing_time` VARCHAR(255) NULL,
  `case_number` VARCHAR(255) NOT NULL,
  `agenda` VARCHAR(255) NULL,
  `courtroom` VARCHAR(255) NULL,
  `parties_summary` LONGTEXT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `raw_payload` LONGTEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  `last_seen_at` DATETIME NULL,
  `deactivated_at` DATETIME NULL,
  UNIQUE KEY `sipp_schedules_external_id_unique` (`external_id`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `sipp_schedules` (`id`, `external_id`, `hearing_date`, `hearing_time`, `case_number`, `agenda`, `courtroom`, `parties_summary`, `source_url`, `raw_payload`, `is_active`, `created_at`, `updated_at`, `last_seen_at`, `deactivated_at`) VALUES (1, 'ff83b51f05bffed591ac7cb80b8afd80eee19fb8', '2026-03-13 00:00:00', '08:30', '12/Pdt.G/2026/PN.Tgt', 'Mediasi', 'Ruang Sidang 1', 'PT Nusantara vs CV Paser Jaya', 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang', '["12\\/Pdt.G\\/2026\\/PN.Tgt","2026-03-13","08:30","Mediasi","Ruang Sidang 1"]', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, NULL);
INSERT INTO `sipp_schedules` (`id`, `external_id`, `hearing_date`, `hearing_time`, `case_number`, `agenda`, `courtroom`, `parties_summary`, `source_url`, `raw_payload`, `is_active`, `created_at`, `updated_at`, `last_seen_at`, `deactivated_at`) VALUES (2, '8d6ef8ca611e2db66eb0e06c9a243921e1c9cbd2', '2026-03-14 00:00:00', '10:00', '54/Pid.B/2026/PN.Tgt', 'Pembuktian', 'Ruang Sidang 2', 'Negara vs Budi Santoso', 'https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang', '["54\\/Pid.B\\/2026\\/PN.Tgt","2026-03-14","10:00","Pembuktian","Ruang Sidang 2"]', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29', NULL, NULL);

-- ------------------------------------------------------------
-- Table: surveys
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `surveys`;
CREATE TABLE `surveys` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `survey_type` VARCHAR(255) NOT NULL,
  `period` VARCHAR(255) NOT NULL,
  `score` DECIMAL(10,2) NULL,
  `link_detail` VARCHAR(255) NULL,
  `summary` LONGTEXT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  INDEX `surveys_survey_type_period_index` (`survey_type`, `period`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `surveys` (`id`, `survey_type`, `period`, `score`, `link_detail`, `summary`, `created_at`, `updated_at`) VALUES (1, 'skm', '2026-Q1', 89.5, 'https://example.com/surveys/skm', 'Ringkasan hasil survei semester berjalan.', '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `surveys` (`id`, `survey_type`, `period`, `score`, `link_detail`, `summary`, `created_at`, `updated_at`) VALUES (2, 'ipk', '2026-Q1', 92, 'https://example.com/surveys/ipk', 'Ringkasan hasil survei semester berjalan.', '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `surveys` (`id`, `survey_type`, `period`, `score`, `link_detail`, `summary`, `created_at`, `updated_at`) VALUES (3, 'spkp', '2026-Q1', 90.25, 'https://example.com/surveys/spkp', 'Ringkasan hasil survei semester berjalan.', '2026-08-13 09:24:29', '2026-08-13 09:24:29');

-- ------------------------------------------------------------
-- Table: system_updates
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `system_updates`;
CREATE TABLE `system_updates` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `version` VARCHAR(255) NULL,
  `from_version` VARCHAR(255) NULL,
  `git_sha` VARCHAR(255) NULL,
  `status` VARCHAR(255) NOT NULL,
  `channel` VARCHAR(255) NOT NULL DEFAULT 'stable',
  `release_url` VARCHAR(255) NULL,
  `artifact_path` VARCHAR(255) NULL,
  `checksum` VARCHAR(255) NULL,
  `backup_path` VARCHAR(255) NULL,
  `started_by` BIGINT NULL,
  `started_at` DATETIME NULL,
  `finished_at` DATETIME NULL,
  `logs` LONGTEXT NULL,
  `manifest` LONGTEXT NULL,
  `error` LONGTEXT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  INDEX `system_updates_status_index` (`status`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: tags
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `tags`;
CREATE TABLE `tags` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(255) NOT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `tags_slug_unique` (`slug`),
  UNIQUE KEY `tags_name_unique` (`name`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: users
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `nip` VARCHAR(255) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `role` VARCHAR(255) NOT NULL DEFAULT 'staff_humas',
  `last_login_at` DATETIME NULL,
  `password` VARCHAR(255) NOT NULL,
  `remember_token` VARCHAR(255) NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY `users_nip_unique` (`nip`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `users` (`id`, `nip`, `name`, `role`, `last_login_at`, `password`, `remember_token`, `created_at`, `updated_at`, `is_active`) VALUES (1, '199309172020121010', 'Admin IT', 'admin_it', NULL, '$2y$12$U7x0dgIE9eSfls9zxHRcF.lLdNKZe1E/RIrHs0aInW0cC.0hvi0Ai', NULL, '2026-08-13 09:24:28', '2026-08-13 09:24:28', 1);
INSERT INTO `users` (`id`, `nip`, `name`, `role`, `last_login_at`, `password`, `remember_token`, `created_at`, `updated_at`, `is_active`) VALUES (2, '199002152015021001', 'Staff Humas', 'staff_humas', NULL, '$2y$12$/uPYeEGRBAzZigq0FOzKFuTzaufeg3f1s1c5w.UlEZLHPDHNlT3PK', NULL, '2026-08-13 09:24:29', '2026-08-13 09:24:29', 1);

-- ------------------------------------------------------------
-- Table: visitor_events
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `visitor_events`;
CREATE TABLE `visitor_events` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `session_hash` VARCHAR(255) NOT NULL,
  `path` VARCHAR(255) NOT NULL,
  `ip_address` VARCHAR(45) NULL,
  `user_agent` LONGTEXT NULL,
  `referer` VARCHAR(255) NULL,
  `visited_at` DATETIME NOT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  INDEX `visitor_events_visited_at_index` (`visited_at`),
  INDEX `visitor_events_session_hash_index` (`session_hash`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table: visitor_stats
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `visitor_stats`;
CREATE TABLE `visitor_stats` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `date` DATE NULL,
  `count` BIGINT NOT NULL DEFAULT 0,
  `type` VARCHAR(255) NOT NULL,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `visitor_stats_date_type_unique` (`date`, `type`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `visitor_stats` (`id`, `date`, `count`, `type`, `created_at`, `updated_at`) VALUES (1, '2026-08-13 00:00:00', 128, 'daily', '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `visitor_stats` (`id`, `date`, `count`, `type`, `created_at`, `updated_at`) VALUES (2, '2026-08-10 00:00:00', 640, 'weekly', '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `visitor_stats` (`id`, `date`, `count`, `type`, `created_at`, `updated_at`) VALUES (3, '2026-08-01 00:00:00', 2140, 'monthly', '2026-08-13 09:24:29', '2026-08-13 09:24:29');
INSERT INTO `visitor_stats` (`id`, `date`, `count`, `type`, `created_at`, `updated_at`) VALUES (4, NULL, 18425, 'total', '2026-08-13 09:24:29', '2026-08-13 09:24:29');

-- ------------------------------------------------------------
-- Table: youtube_items
-- ------------------------------------------------------------
DROP TABLE IF EXISTS `youtube_items`;
CREATE TABLE `youtube_items` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `source_name` VARCHAR(255) NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `video_id` VARCHAR(255) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `watch_url` VARCHAR(255) NOT NULL,
  `embed_url` VARCHAR(255) NOT NULL,
  `thumbnail_url` VARCHAR(255) NULL,
  `summary` LONGTEXT NULL,
  `published_at` DATETIME NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NULL,
  `updated_at` DATETIME NULL,
  UNIQUE KEY `youtube_items_video_id_unique` (`video_id`),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `youtube_items` (`id`, `source_name`, `source_url`, `video_id`, `title`, `watch_url`, `embed_url`, `thumbnail_url`, `summary`, `published_at`, `is_active`, `created_at`, `updated_at`) VALUES (1, 'PN Tanah Grogot', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCxfoRjLZ1v7pFv5bL5arP8Q', 'abc123video', 'Sosialisasi layanan PTSP terpadu', 'https://www.youtube.com/watch?v=abc123video', 'https://www.youtube.com/embed/abc123video', 'https://i.ytimg.com/vi/abc123video/hqdefault.jpg', 'Video sosialisasi layanan PTSP dan informasi publik.', '2026-08-11 09:24:29', 1, '2026-08-13 09:24:29', '2026-08-13 09:24:29');

SET FOREIGN_KEY_CHECKS = 1;

