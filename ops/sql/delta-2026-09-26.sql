-- ─────────────────────────────────────────────────────────────────────────
-- Web CMS delta pack — 2026-09-26
-- Target: production DB via phpMyAdmin → SQL tab → paste whole file → Go
--
-- Purpose: apply the PDF Viewer Toggle migrations to databases that have not
-- had them run by a deploy yet (spec spec-feature-pdf-viewer-toggle):
--   1. 2026_09_25_000001_add_pdf_viewer_enabled_to_posts_table
--   2. 2026_09_25_000002_backfill_strip_redundant_pdf_embed_markers
--   3. 2026_09_25_000003_backfill_remaining_pdf_embed_markers
--
-- Requires MySQL 8 (REGEXP_REPLACE / ICU). Every section is guarded on
-- information_schema, so this file is safe to run more than once.
--
-- Note: a deploy via the app already runs these through `php artisan
-- migrate --force`; use this pack only for databases updated manually.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 1. Add posts.pdf_viewer_enabled if missing (default true = current behavior) ──
SET @col := (SELECT COUNT(DISTINCT COLUMN_NAME) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts'
    AND COLUMN_NAME = 'pdf_viewer_enabled');
SET @sql := IF(@col = 0,
  'ALTER TABLE `posts` ADD COLUMN `pdf_viewer_enabled` TINYINT(1) NOT NULL DEFAULT 1 AFTER `is_featured`',
  'SELECT 1');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- ── 2. Strip markers written AFTER the class token (migration 000002 semantics) ──
UPDATE `posts`
SET `content` = REGEXP_REPLACE(
  `content`,
  '(<div[^>]*\\bwp-attachment\\b[^>]*?)\\s+data-pdf-embed="1"',
  '$1', 1, 0, 'i')
WHERE `content` LIKE '%data-pdf-embed="1"%'
  AND `content` LIKE '%wp-attachment%';

-- ── 3a. Corrective: strip markers written BEFORE the class attribute ─────
UPDATE `posts`
SET `content` = REGEXP_REPLACE(
  `content`,
  '(<div[^>]*\\bclass\\s*=\\s*["''][^"'']*\\bwp-attachment\\b[^"'']*["''][^>]*?)\\s+data-pdf-embed="1"',
  '$1', 1, 0, 'i')
WHERE `content` LIKE '%data-pdf-embed="1"%'
  AND `content` LIKE '%wp-attachment%';

-- ── 3b. Corrective: strip markers written BEFORE the class attribute (reversed) ──
UPDATE `posts`
SET `content` = REGEXP_REPLACE(
  `content`,
  '(<div[^>]*?)\\s+data-pdf-embed="1"([^>]*\\bclass\\s*=\\s*["''][^"'']*\\bwp-attachment\\b[^"'']*["''][^>]*>)',
  '$1$2', 1, 0, 'i')
WHERE `content` LIKE '%data-pdf-embed="1"%'
  AND `content` LIKE '%wp-attachment%';

-- ── 4. Record the migrations as applied (idempotent, keyed by name) ──────
SET @next_batch := (SELECT COALESCE(MAX(`batch`), 0) + 1 FROM (SELECT `batch` FROM `migrations`) AS b);

INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_09_25_000001_add_pdf_viewer_enabled_to_posts_table', @next_batch FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE m.`migration` = '2026_09_25_000001_add_pdf_viewer_enabled_to_posts_table');

INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_09_25_000002_backfill_strip_redundant_pdf_embed_markers', @next_batch FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE m.`migration` = '2026_09_25_000002_backfill_strip_redundant_pdf_embed_markers');

INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_09_25_000003_backfill_remaining_pdf_embed_markers', @next_batch FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE m.`migration` = '2026_09_25_000003_backfill_remaining_pdf_embed_markers');

-- ── Done. Verify: ────────────────────────────────────────────────────────
--   SELECT COLUMN_TYPE, COLUMN_DEFAULT FROM information_schema.COLUMNS
--     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts'
--       AND COLUMN_NAME = 'pdf_viewer_enabled';
--   -- expect tinyint(1), default '1'
--   SELECT COUNT(*) FROM `posts` WHERE `content` LIKE '%data-pdf-embed="1"%';
--   -- expect 0 (all redundant markers stripped)
--   SELECT migration, batch FROM migrations WHERE migration LIKE '2026_09_25%';
--   -- expect the three rows above
