# Ops Assets

This directory contains the production deployment assets: the single-VPS Apache templates described in `prd.md`, the cPanel first-run bootstrap, and the ops runbooks.

- `apache/` contains the reverse-proxy vhost template.
- `bootstrap/` contains the cPanel first-run bootstrap runner (`migrate.php`) plus htaccess/index stubs.
- `cron/` contains the Laravel scheduler entry for `/etc/cron.d`.
- `supervisor/` contains the queue worker template.
- `systemd/` contains the Next.js standalone service template.
- `scripts/` contains deploy and smoke-check helpers.

Primary runbooks:

- [Environment matrix](<repo-root>/ops/ENVIRONMENT.md)
- [Credential rotation runbook 2026-11-20](<repo-root>/ops/SECURITY-ROTATION-2026-11-20.md)
- [Deployment runbook](<repo-root>/ops/DEPLOYMENT.md)
- [Cache and freshness](<repo-root>/ops/CACHE.md)
- [Backup and restore](<repo-root>/ops/BACKUP-RESTORE.md)
- [WordPress migration rehearsal](<repo-root>/ops/MIGRATION-REHEARSAL.md)
- [Private PDF host cutover rehearsal](<repo-root>/ops/PDF_CUTOVER_REHEARSAL.md) (blocked: needs T00 host evidence + operator approval)
- [Private PDF host rehearsal (T00 checklist)](<repo-root>/ops/PDF_HOST_REHEARSAL.md)
