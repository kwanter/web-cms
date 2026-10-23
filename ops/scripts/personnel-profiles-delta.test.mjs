import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const deltaUrl = new URL("../sql/delta-2026-10-23-personnel-profiles.draft.sql", import.meta.url);
const statements = () => readFileSync(deltaUrl, "utf8")
  .replace(/^--.*$/gm, "")
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

test("draft only creates the missing personnel table in the confirmed CMS database", () => {
  const sql = statements();
  assert.equal(sql.length, 2);
  assert.match(sql[0], /^CREATE TABLE `pntanahf_web-cms`\.`personnel_profiles` \(/);
  assert.equal(sql[1], "SHOW CREATE TABLE `pntanahf_web-cms`.`personnel_profiles`");
  assert.doesNotMatch(sql.join(";"), /\b(?:DROP|DELETE|TRUNCATE|ALTER|INSERT|UPDATE|REPLACE|USE)\b/i);
  assert.doesNotMatch(sql.join(";"), /sipp_schedules|`migrations`|IF NOT EXISTS/i);
});

test("draft preserves the generated-column single-active-role-model invariant", () => {
  const sql = statements()[0];
  assert.match(sql, /`id` bigint unsigned NOT NULL AUTO_INCREMENT/);
  assert.match(sql, /enum\('role_model','change_agent'\)/);
  assert.match(sql, /`active_role_model` tinyint unsigned GENERATED ALWAYS AS .* VIRTUAL/);
  assert.match(sql, /`category` = _utf8mb4'role_model'/);
  assert.match(sql, /`is_active` = 1/);
  assert.match(sql, /UNIQUE KEY `personnel_profiles_active_role_model_unique` \(`active_role_model`\)/);
  assert.match(sql, /KEY `personnel_profiles_is_active_sort_order_index` \(`is_active`,`sort_order`\)/);
  assert.match(sql, /ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci$/);
  assert.doesNotMatch(sql, /FOREIGN KEY/);
});

test("draft distinguishes local runtime validation from production authorization", () => {
  const sql = readFileSync(deltaUrl, "utf8");
  assert.match(sql, /DRAFT: NOT AUTHORIZED FOR PRODUCTION IMPORT/);
  assert.match(sql, /Targeted runtime validation passed on isolated MySQL 8\.0\.46/);
  assert.match(sql, /execution on cPanel remain unverified/);
  assert.match(sql, /verified backup and staging validation/);
  assert.match(sql, /migration ledger.*separate/i);
});
