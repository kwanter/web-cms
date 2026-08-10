# Ops Assets

This directory contains the production cutover assets for the single-VPS Apache deployment described in `prd.md`.

- `apache/` contains the reverse-proxy vhost template.
- `cron/` contains the Laravel scheduler entry for `/etc/cron.d`.
- `supervisor/` contains the queue worker template.
- `systemd/` contains the Next.js standalone service template.
- `scripts/` contains deploy and smoke-check helpers.

Primary runbooks:

- [Environment matrix](<repo-root>/ops/ENVIRONMENT.md)
- [Deployment runbook](<repo-root>/ops/DEPLOYMENT.md)
- [Backup and restore](<repo-root>/ops/BACKUP-RESTORE.md)
- [WordPress migration rehearsal](<repo-root>/ops/MIGRATION-REHEARSAL.md)
