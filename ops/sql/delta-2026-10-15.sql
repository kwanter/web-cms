-- ─────────────────────────────────────────────────────────────────────────
-- Web CMS delta pack — 2026-10-15
-- Target: production DB via phpMyAdmin → SQL tab → paste whole file → Go
--
-- Purpose: seed the settings rows added by release 1.21.6 (NO schema change —
-- this pack only INSERTs into the existing `settings` table):
--   1. 2026_10_15_000001_add_sipp_sync_toggles
--      (sipp_schedule_sync_enabled, sipp_statistics_sync_enabled)
--
-- Why: with the office-LAN push runner feeding production, the hosting must
-- stop trying to fetch SIPP itself (its outbound connection is refused).
-- Both toggles default to true; set them to false from the dashboard
-- (Pengaturan → Integrations) when the runner is in use.
--
-- Every INSERT is guarded by the unique `key` (INSERT IGNORE), so this file
-- is safe to run more than once and never overwrites a changed value.
--
-- Note: a deploy via the app already runs this through `php artisan
-- migrate --force`; use this pack only for databases updated manually.
-- ─────────────────────────────────────────────────────────────────────────

-- ── 1. In-app SIPP schedule fetch toggle ─────────────────────────────────
INSERT IGNORE INTO `settings` (`group`, `key`, `value`, `is_public`, `created_at`, `updated_at`)
VALUES ('integrations', 'sipp_schedule_sync_enabled', 'true', 0, NOW(), NOW());

-- ── 2. In-app SIPP statistics fetch toggle ───────────────────────────────
INSERT IGNORE INTO `settings` (`group`, `key`, `value`, `is_public`, `created_at`, `updated_at`)
VALUES ('integrations', 'sipp_statistics_sync_enabled', 'true', 0, NOW(), NOW());

-- ── 3. Record the migration as applied (idempotent, keyed by name) ───────
INSERT INTO `migrations` (`migration`, `batch`)
SELECT '2026_10_15_000001_add_sipp_sync_toggles',
       (SELECT COALESCE(MAX(`batch`), 0) + 1 FROM (SELECT `batch` FROM `migrations`) AS b)
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT `migration` FROM `migrations`) AS m
  WHERE `m`.`migration` = '2026_10_15_000001_add_sipp_sync_toggles'
);

-- ── 4. Verify (should return 2 rows) ─────────────────────────────────────
SELECT `group`, `key`, `value`, `is_public` FROM `settings`
WHERE `key` IN ('sipp_schedule_sync_enabled', 'sipp_statistics_sync_enabled')
ORDER BY `key`;
