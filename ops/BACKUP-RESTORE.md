# Backup And Restore

## Backup Behavior

The backend already provides a real backup command:

```bash
cd /var/www/web-cms/backend/current
php artisan database:backup
```

Backup artifacts are written to:

- `/var/www/web-cms/backend/current/storage/app/backups`

File naming:

- MySQL: `database-YYYYmmdd-His.sql`
- SQLite: `database-YYYYmmdd-His.sqlite`

Retention is controlled by `BACKUP_RETENTION_DAYS`.

## Required Backup Moments

- Before every production deploy that includes migrations.
- Before every WordPress import rehearsal against staging or production data.
- Before any manual restore drill.

## MySQL Restore Procedure

1. Put Laravel into maintenance mode:

```bash
cd /var/www/web-cms/backend/current
php artisan down
```

2. Restore the selected dump:

```bash
mysql \
  --host=127.0.0.1 \
  --port=3306 \
  --user=web_cms \
  --password \
  web_cms < storage/app/backups/database-YYYYmmdd-His.sql
```

3. Refresh Laravel caches and restart workers:

```bash
php artisan optimize:clear
php artisan optimize
php artisan queue:restart
php artisan up
```

4. Re-run the smoke check:

```bash
./ops/scripts/smoke-check.sh https://example.com
```

## SQLite Restore Procedure

SQLite remains valid for local development and staging drills.

1. Put Laravel into maintenance mode.
2. Copy the chosen `.sqlite` backup over the live database file.
3. Run `php artisan optimize:clear`.
4. Run `php artisan optimize`.
5. Run `php artisan up`.

## Restore Drill Requirement

Before production cutover:

- create a fresh backup
- restore it into staging
- boot the app
- run the smoke check
- confirm admin login, homepage API, and media URLs still work
