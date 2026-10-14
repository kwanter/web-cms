-- ─────────────────────────────────────────────────────────────────────────
-- Web CMS delta pack — 2026-10-14
-- Target: production DB via phpMyAdmin → SQL tab → paste whole file → Go
--
-- Purpose: seed the settings rows added by release 1.21.4 (NO schema change —
-- this pack only INSERTs into the existing `settings` table):
--   1. 2026_10_14_000001_add_hero_image_setting      (hero_title, hero_image)
--   2. 2026_10_14_000002_add_youtube_api_key_setting (youtube_api_key)
--   3. 2026_10_14_000003_add_sipp_api_settings       (sipp_api_url, sipp_api_key)
--
-- Why: hero_image and youtube_api_key never existed as rows (hero_image was
-- only creatable through the Filament form), so the admin settings form
-- rendered no field for them and the homepage hero stayed pinned to the
-- static fallback asset.
--
-- Every INSERT is guarded by the unique `key` (INSERT IGNORE), so this file
-- is safe to run more than once and never overwrites customized values —
-- the production hero_title ("Santun, Integritas, …") is preserved as-is.
--
-- Note: a deploy via the app already runs these through `php artisan
-- migrate --force`; use this pack only for databases updated manually.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 1. hero_title — guarded; production's customized value is kept ───────
INSERT IGNORE INTO `settings` (`group`, `key`, `value`, `is_public`, `created_at`, `updated_at`)
VALUES ('general', 'hero_title', 'Melayani Transparan, Akuntabel, dan Responsif', 1, NOW(), NOW());

-- ── 2. hero_image — new; default matches the previous static fallback ────
INSERT IGNORE INTO `settings` (`group`, `key`, `value`, `is_public`, `created_at`, `updated_at`)
VALUES ('general', 'hero_image', '/assets/hero-cleaner.jpg', 1, NOW(), NOW());

-- ── 3. youtube_api_key — new; PRIVATE (is_public = 0: never appears in the
--       public chrome/homepage payloads). Fill it in from the admin
--       settings form after enabling the YouTube Data API v3. ─────────────
INSERT IGNORE INTO `settings` (`group`, `key`, `value`, `is_public`, `created_at`, `updated_at`)
VALUES ('integrations', 'youtube_api_key', '', 0, NOW(), NOW());

-- ── 3b. sipp_api_url / sipp_api_key — new; the SIPP web's own JSON API
--       (api/v1/jadwal-sidang) becomes the primary sync source once a key is
--       configured. The key is PRIVATE (is_public = 0); ask the SIPP web
--       admin for a key (format sipp_ + 48 hex chars). ─────────────────────
INSERT IGNORE INTO `settings` (`group`, `key`, `value`, `is_public`, `created_at`, `updated_at`)
VALUES ('integrations', 'sipp_api_url', 'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang', 1, NOW(), NOW());

INSERT IGNORE INTO `settings` (`group`, `key`, `value`, `is_public`, `created_at`, `updated_at`)
VALUES ('integrations', 'sipp_api_key', '', 0, NOW(), NOW());

-- ── 4. Record both migrations as applied (idempotent, keyed by name) ─────
INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_10_14_000001_add_hero_image_setting',
       (SELECT COALESCE(MAX(`batch`), 0) + 1 FROM (SELECT `batch` FROM `migrations`) AS b)
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE `m`.`migration` = '2026_10_14_000001_add_hero_image_setting'
);

INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_10_14_000002_add_youtube_api_key_setting',
       (SELECT COALESCE(MAX(`batch`), 0) + 1 FROM (SELECT `batch` FROM `migrations`) AS b)
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE `m`.`migration` = '2026_10_14_000002_add_youtube_api_key_setting'
);

INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_10_14_000003_add_sipp_api_settings',
       (SELECT COALESCE(MAX(`batch`), 0) + 1 FROM (SELECT `batch` FROM `migrations`) AS b)
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE `m`.`migration` = '2026_10_14_000003_add_sipp_api_settings'
);

-- ── 5. Verify (should return 5 rows, is_public matching the values above) ─
SELECT `group`, `key`, `value`, `is_public` FROM `settings`
WHERE `key` IN ('hero_title', 'hero_image', 'youtube_api_key', 'sipp_api_url', 'sipp_api_key')
ORDER BY `key`;
