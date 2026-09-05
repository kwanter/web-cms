# Backend

This is the Laravel 12 + Filament admin application for the PN Tanah Grogot CMS.

## Common Commands

- Install dependencies: `composer install`
- Create env: `cp .env.example .env`
- Generate key: `php artisan key:generate`
- Run migrations and seeders: `php artisan migrate --seed` (requires `ADMIN_INITIAL_PASSWORD` and `STAFF_INITIAL_PASSWORD` in `.env`; `composer setup` is the full first-time bootstrap)
- Start local dev server: `php artisan serve`
- Run tests: `php artisan test`
- Run backup: `php artisan database:backup`
- Import WordPress content (gated, requires `WORDPRESS_IMPORT_ENABLED=true`): `php artisan wordpress:import-rest https://www.pn-tanah-grogot.go.id`

## Production References

- [Repository overview](../README.md)
- [Deployment runbook](../ops/DEPLOYMENT.md)
- [Environment matrix](../ops/ENVIRONMENT.md)
- [Backup and restore](../ops/BACKUP-RESTORE.md)
- [Migration rehearsal](../ops/MIGRATION-REHEARSAL.md)
