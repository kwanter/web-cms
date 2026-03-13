# Backend

This is the Laravel 12 + Filament admin application for the PN Tanah Grogot CMS.

## Common Commands

- Install dependencies: `composer install`
- Create env: `cp .env.example .env`
- Generate key: `php artisan key:generate`
- Run migrations and seeders: `php artisan migrate --seed`
- Start local dev server: `php artisan serve`
- Run tests: `php artisan test`
- Run backup: `php artisan database:backup`
- Import WordPress content: `php artisan wordpress:import /absolute/path/to/export.xml`

## Production References

- [Repository overview](/Users/macbook/Documents/Developer/php/web-cms/README.md)
- [Deployment runbook](/Users/macbook/Documents/Developer/php/web-cms/ops/DEPLOYMENT.md)
- [Environment matrix](/Users/macbook/Documents/Developer/php/web-cms/ops/ENVIRONMENT.md)
- [Backup and restore](/Users/macbook/Documents/Developer/php/web-cms/ops/BACKUP-RESTORE.md)
- [Migration rehearsal](/Users/macbook/Documents/Developer/php/web-cms/ops/MIGRATION-REHEARSAL.md)
