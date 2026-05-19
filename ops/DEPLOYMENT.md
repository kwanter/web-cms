# Deployment Runbook

## Server Prerequisites

- Ubuntu or Debian VPS with Apache as the public web server.
- PHP-FPM 8.2+ with the extensions required by Laravel.
- Node.js 22+ or 25+ and `Bun`.
- MySQL 8+.
- Supervisor for queue workers.
- cron for the Laravel scheduler.
- Enabled Apache modules:
  - `proxy`
  - `proxy_http`
  - `proxy_fcgi`
  - `rewrite`
  - `headers`
  - `ssl`

## Suggested Directory Layout

- Backend release: `/var/www/web-cms/backend/current`
- Frontend release: `/var/www/web-cms/frontend/current`
- Frontend env file: `/etc/web-cms/frontend.env`
- Logs:
  - `/var/log/apache2/web-cms-access.log`
  - `/var/log/apache2/web-cms-error.log`
  - `/var/log/web-cms/frontend.log`
  - `/var/log/web-cms/frontend-error.log`
  - `/var/log/web-cms/backend-queue.log`
  - `/var/log/web-cms/scheduler.log`

## Initial Provisioning

1. Copy the backend and frontend code onto the VPS.
2. Create the backend `.env` using the values in [ops/ENVIRONMENT.md](/Users/macbook/Documents/Developer/php/web-cms/ops/ENVIRONMENT.md).
3. Create `/etc/web-cms/frontend.env` with `NODE_ENV`, `HOSTNAME`, `PORT`, `FRONTEND_URL`, and `BACKEND_API_BASE_URL`.
4. Install the Apache vhost template from [ops/apache/web-cms-vhost.conf.example](/Users/macbook/Documents/Developer/php/web-cms/ops/apache/web-cms-vhost.conf.example) and replace the example domain, certificate paths, PHP-FPM socket, and release paths.
5. Install the Supervisor config from [ops/supervisor/backend-queue.conf.example](/Users/macbook/Documents/Developer/php/web-cms/ops/supervisor/backend-queue.conf.example).
6. Install the systemd service from [ops/systemd/web-cms-frontend.service.example](/Users/macbook/Documents/Developer/php/web-cms/ops/systemd/web-cms-frontend.service.example).
7. Install the cron entry from [ops/cron/web-cms-scheduler.cron.example](/Users/macbook/Documents/Developer/php/web-cms/ops/cron/web-cms-scheduler.cron.example).
8. Enable the Apache site, reload Apache, reload Supervisor, and enable the frontend systemd service.

## Backend Deploy Sequence

Use [ops/scripts/deploy-backend.sh](/Users/macbook/Documents/Developer/php/web-cms/ops/scripts/deploy-backend.sh) after updating the backend release directory.

The backend deploy script performs:

- `composer install --no-dev --prefer-dist --optimize-autoloader`
- maintenance mode
- `php artisan migrate --force`
- `php artisan storage:link` if the symlink is missing
- `php artisan optimize:clear`
- `php artisan optimize`
- `php artisan queue:restart`
- maintenance mode exit

## Frontend Deploy Sequence

Use [ops/scripts/deploy-frontend.sh](/Users/macbook/Documents/Developer/php/web-cms/ops/scripts/deploy-frontend.sh) after updating the frontend release directory.

The frontend deploy script performs:

- `bun install --frozen-lockfile`
- `bun run build`
- copies `public/` into `.next/standalone/public`
- copies `.next/static` into `.next/standalone/.next/static`
- restarts the `web-cms-frontend` systemd service

The Next.js runtime is configured for `output: "standalone"`, so Apache only needs to proxy requests to `127.0.0.1:3000`.

## Post-Deploy Validation

Run the smoke check script after every backend or frontend deploy:

```bash
./ops/scripts/smoke-check.sh https://example.com
```

Also verify manually:

- home page renders dynamic CMS sections
- `/admin/login` loads
- `/api/v1/public/homepage` returns JSON
- `/jadwal-sidang` renders live schedule data
- `/hubungi-kami` map and contact details render
- previews from Filament still open on the public domain

## In-App Update System

GitHub package updates are documented in [ops/UPDATE-SYSTEM.md](/Users/macbook/Documents/Developer/php/web-cms/ops/UPDATE-SYSTEM.md).

Release packages are built by `.github/workflows/release.yml` and installed from the admin dashboard:

```text
/cms/dashboard/system-updates
```

The updater installs both Laravel backend and Next.js standalone frontend by extracting the GitHub package into a cPanel staging directory, backing up current files, then copying into configured cPanel paths:

```text
UPDATER_BACKEND_PATH=/home/CPANEL_USER/web-cms/backend
UPDATER_FRONTEND_PATH=/home/CPANEL_USER/web-cms/frontend
```

No systemd or symlink release swap is required in cPanel mode. Production must set `UPDATER_ENABLED=true`, `UPDATER_DRIVER=cpanel`, cPanel paths, and `UPDATER_BACKUP_COMMAND` before using the Install button. If `UPDATER_NODE_RESTART_COMMAND` is empty, restart the Node.js App manually from cPanel after frontend updates.

## Rollback

1. Keep the previous backend and frontend release directories until validation passes.
2. Prefer `php artisan updater:rollback` or the `/cms/dashboard/system-updates` Rollback button.
3. If the deployment fails before migrations run, switch back to the previous release and restart the frontend service.
4. If the deployment fails after an irreversible data change, restore the latest database backup using [ops/BACKUP-RESTORE.md](/Users/macbook/Documents/Developer/php/web-cms/ops/BACKUP-RESTORE.md).
5. Re-run `php artisan queue:restart` after the rollback to ensure workers drop the bad release from memory.
