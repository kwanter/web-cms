# ops/sql — Database snapshots for phpMyAdmin

Generated from the real Laravel migrations executed against MySQL 8 (never
hand-written, never from SQLite). Regenerate after merging new migrations — the
filename carries the version it matches.

## Files

- `schema-v1.22.3-personnel-profiles-46f5a6b1.sql` — **current** full structure
  (36 tables) + the `migrations` table rows as of v1.22.3 (66 migrations,
  newest `2026_10_21_000001_create_personnel_profiles_table`). Generated from
  the real Laravel migrations against MySQL 8. Use this for fresh installs.
- `schema-v1.18.0.sql` — superseded full structure (35 tables) + the
  `migrations` table rows as of v1.18.0 (58 migrations, newest
  `2026_09_19_000001_add_unique_to_surveys_type_period`). The private-PDF
  feature (v1.17/v1.18) added **no** schema changes; `delta-2026-09-21.sql`
  brings a pre-2026-09-21 database to migration 58.
- `schema-v1.10.0.sql` — superseded full structure (35 tables) + `migrations`
  rows as of v1.10.0 (newest migration `2026_08_21_000001`). Kept for
  reference; v1.9.0 and v1.10.0 added **no** schema changes either.
- `delta-2026-09-10-audit-logs.sql` — one-table fix (SUPERSEDED by the
  prod-sync pack below, kept for reference).
- `delta-2026-09-10-prod-sync.sql` — **the full production delta** built from
  the operator's 2026-09-10 16:13 dump: creates the missing `audit_logs`
  table, applies the six index/cleanup migrations (51–55) whose rows had been
  deleted from `migrations`, and re-inserts rows 50–55. Types matched to this
  database's SIGNED ids (UNSIGNED repo shapes caused MySQL #3780). Run once.
  After running: migrations count = 55, tables = 35 app tables (+2 foreign
  `scan_*` tables, left alone).
- `delta-2026-09-13.sql` — post-survey-respondents + max_score pack; brings a
  2026-09-10-dump-state database up to migration 57
  (`2026_09_12_000002`). Every section is information_schema-guarded.
- `delta-2026-09-21.sql` — **only** migration 58
  (`2026_09_19_000001_add_unique_to_surveys_type_period`): drops the old plain
  `surveys_survey_type_period_index`, adds the unique
  `surveys_survey_type_period_unique`, and records the migration row. Includes
  a duplicate pre-flight check that must return zero rows. Run AFTER
  delta-2026-09-13.sql if that one was never applied. After running:
  migrations count = 58 at that point in the release history.

## Which case are you in?

### 1. Fresh / empty database (new install)

Import `schema-v1.22.3-personnel-profiles-46f5a6b1.sql` via phpMyAdmin → Import.
It creates every table and inserts the `migrations` rows so a later
`php artisan migrate` (the updater runs `migrate --force` best-effort on every
cutover) knows everything is applied and skips instead of failing on existing
tables.

The file is structure-only — it does NOT create the initial admin users, settings,
or content. Those come from the app (seeder on first boot) or the Filament/admin
UI. A schema-only import will boot to an empty site, not a broken one.

### 2. Existing production database — DO NOT import this file

This full-install dump includes `DROP TABLE IF EXISTS` statements before each
table definition. Importing it into an existing database can delete and recreate
its tables, destroying their data. To check whether your production DB is
current, run this in phpMyAdmin (SQL tab) against the CMS database:

```sql
SELECT COUNT(*) AS applied FROM migrations;
```

- **66** → your database matches v1.22.3 exactly. Nothing to do.
- **Fewer than 66** → run
  `SELECT migration FROM migrations ORDER BY batch, id;`, paste the output to the
  assistant, and you'll get an exact per-migration delta pack in MySQL dialect.

The count alone can still hide a missing table (a table dropped out-of-band
while its migrations row stays). To fully verify, compare the table list too:

```sql
SELECT table_name FROM information_schema.tables
WHERE table_schema = DATABASE() ORDER BY table_name;
```

36 tables expected (excluding any foreign `scan_*` tables). On 2026-09-10 the
production DB failed exactly this check: 55/55 migrations but no `audit_logs`
table — fixed by `delta-2026-09-10-audit-logs.sql`.

Warning for the delta case: migrations 45–49 of that list
(`2026_06_21_084235` … `2026_08_12_000003_drop_taxonomy_json_columns`) are not
pure DDL — `backfill_taxonomy_from_post_json` **moves data** from the old
`categories_json`/`tags_json` columns into `categories`/`tags`/`post_category`/
`post_tag` before the columns are dropped. Applying those as hand-run DDL alone
would lose existing post taxonomy. Ask for the generated delta instead of
hand-writing it.

## Regenerating

Variant A — standalone MySQL 8 container (no `.env.docker` needed; used to
produce `schema-v1.18.0.sql`):

```bash
# from repo root
docker run -d --name webcms-schema-probe \
  -e MYSQL_ROOT_PASSWORD=probepw -e MYSQL_DATABASE=web_cms_schema_probe \
  -p 13306:3306 mysql:8.0
until docker exec webcms-schema-probe mysql -uroot -pprobepw --connect-timeout=2 -N -e 'SELECT 1' | grep -qx '1'; do sleep 1; done

cd backend
DB_CONNECTION=mysql DB_HOST=127.0.0.1 DB_PORT=13306 DB_DATABASE=web_cms_schema_probe \
  DB_USERNAME=root DB_PASSWORD=probepw APP_KEY="base64:$(openssl rand -base64 32)" \
  php artisan migrate --force
cd ..

docker exec webcms-schema-probe sh -c \
  'mysqldump -uroot -pprobepw --no-data --skip-comments --set-gtid-purged=OFF web_cms_schema_probe' \
  > ops/sql/schema-<VERSION>.sql
docker exec webcms-schema-probe sh -c \
  'mysqldump -uroot -pprobepw --no-create-info --skip-comments --set-gtid-purged=OFF web_cms_schema_probe migrations' \
  >> ops/sql/schema-<VERSION>.sql
docker rm -f webcms-schema-probe
```

Verify before committing: `grep -c '^CREATE TABLE'` = 36, and the migrations
INSERT carries one tuple per migration (66 at v1.22.3).

Variant B — the docker compose stack (requires `.env.docker`):

```bash
# from repo root; requires the docker stack running
set -a && source .env.docker && set +a
docker compose exec -T db sh -c "mysql -uroot -p\"$MYSQL_ROOT_PASSWORD\" -e \"CREATE DATABASE web_cms_schema_probe; GRANT ALL PRIVILEGES ON web_cms_schema_probe.* TO '$MYSQL_USER'@'%'; FLUSH PRIVILEGES;\""
docker compose --env-file .env.docker run --rm --entrypoint "" -e DB_DATABASE=web_cms_schema_probe backend sh -c "cd /app/backend && php artisan migrate --force"
docker compose --env-file .env.docker exec -T db sh -c "mysqldump -uroot -p\"$MYSQL_ROOT_PASSWORD\" --no-data --skip-comments --set-gtid-purged=OFF web_cms_schema_probe" > ops/sql/schema-<VERSION>.sql
docker compose --env-file .env.docker exec -T db sh -c "mysqldump -uroot -p\"$MYSQL_ROOT_PASSWORD\" --no-create-info --skip-comments --set-gtid-purged=OFF web_cms_schema_probe migrations" >> ops/sql/schema-<VERSION>.sql
docker compose --env-file .env.docker exec -T db sh -c "mysql -uroot -p\"$MYSQL_ROOT_PASSWORD\" -e \"DROP DATABASE web_cms_schema_probe;\""
```
