# Backup And Restore

Target host: cPanel shared hosting. Paths below use the cPanel layout from
`ops/CPANEL_DEPLOYMENT.md`. For a VPS deployment, substitute
`/var/www/web-cms/backend/current` (see `ops/DEPLOYMENT.md` "VPS alternative").

## Backup Behavior

The backend already provides a real backup command:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan database:backup
10→```

Backup artifacts are written to:

- `/home/CPANEL_USER/web-cms/backend/storage/app/backups`

File naming:

- MySQL: `database-YYYYmmdd-His.sql`
- SQLite: `database-YYYYmmdd-His.sqlite`

Retention is controlled by `BACKUP_RETENTION_DAYS`.

Each run writes a status marker to `storage/app/backups/last-run.json`
(`{status: success|failure, finished_at, path?}`) — success AND failure —
which the admin dashboard health widget surfaces as the last-backup row.
A stale timestamp there means the backup cron is dead, not that backups are
slow.

## Required Backup Moments

- Before every production deploy that includes migrations.
- Before every WordPress import rehearsal against staging or production data.
- Before any manual restore drill.

## Off-Host Copy Requirement (production)

`BACKUP_OFFHOST_PATH` is **required on production cPanel hosts**. Backups
that live only under `storage/app/backups` share fate with the app tree: a
full-disk event, a bad updater cutover, or an account wipe destroys the
only copy together with the database it protects.

- Point it at a location on a different mount or quota (e.g.
  `/home/CPANEL_USER/backups/web-cms` on the account's backup volume, or a
  mounted remote target the host offers).
- Verify after the first scheduled run that the copy exists at the target.
- The copy is fail-soft by design: a copy failure never fails the backup
  run (the local artifact is still written), so check the off-host copy
  explicitly, not the run exit code.

## Restore Drill Requirement

Before production cutover:

- create a fresh backup
- restore it into staging
- boot the app
- run the smoke check
- confirm admin login, homepage API, and media URLs still work

## No-SSH Restore Drill (File Manager + phpMyAdmin)

Run this drill at least once per production host so the restore path is
known-good before it is needed under pressure. No Terminal/SSH required.

1. **Download the dump.** In cPanel → File Manager, navigate to
   `backend/storage/app/backups/` (or the `BACKUP_OFFHOST_PATH` target),
   select the newest `database-YYYYmmdd-His.sql`, and Download it locally.
2. **Snapshot current state.** Via phpMyAdmin, export the live
   `web_cms` database (gzip, quick) as a safety copy before importing over
   it.
3. **Put the app in maintenance mode.** Add a temporary cPanel cron
   `* * * * * php /home/CPANEL_USER/web-cms/backend/artisan down`
   (runs within a minute; remove the cron right after), or use the
   Filament maintenance toggle if available. If neither is acceptable,
   import during the lowest-traffic window and accept brief errors.
4. **Import via phpMyAdmin.** cPanel → Databases → phpMyAdmin → select the
   `web_cms` database → Import → choose the downloaded `.sql` → Format:
   SQL → Go. For dumps larger than the upload limit, split the file or use
   the "Upload directory" / gzip options the host provides.
5. **Bring the app back up.** Run
   `php /home/CPANEL_USER/web-cms/backend/artisan up`
   via the same temporary cron (then remove the cron).
6. **Verify health endpoint.**
   `curl https://api.<domain>/api/v1/health` (or open in browser) must
   return `200` with the health JSON.
7. **Smoke-verify content.** Homepage loads posts; one article detail page
   renders; `/admin/login` loads; a media URL from the restored posts
   returns an image.
8. **Record the drill** (date, dump file used, issues) next to the host's
   ops notes. A drill older than the last major release must be re-run.

## MySQL Restore Procedure (cPanel)

Requires cPanel Terminal (or the phpMyAdmin import path in the drill
above). VPS: replace paths with `/var/www/web-cms/backend/current`.

1. Put Laravel into maintenance mode:

```bash
cd /home/CPANEL_USER/web-cms/backend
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

4. Re-run the smoke check (no standalone smoke script exists; use these):

```bash
curl -fsS https://api.pn-tanahgrogot.go.id/api/v1/health
curl -fsSI https://api.pn-tanahgrogot.go.id/admin/login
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
