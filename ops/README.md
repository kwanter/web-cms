# Ops Assets

This directory contains the production cutover assets for the single-VPS Apache deployment described in `prd.md`.

- `apache/` contains the reverse-proxy vhost template.
- `cron/` contains the Laravel scheduler entry for `/etc/cron.d`.
- `supervisor/` contains the queue worker template.
- `systemd/` contains the Next.js standalone service template.
- `scripts/` contains deploy and smoke-check helpers.

Primary runbooks:

- [Environment matrix](/Users/macbook/Documents/Developer/php/web-cms/ops/ENVIRONMENT.md)
- [Deployment runbook](/Users/macbook/Documents/Developer/php/web-cms/ops/DEPLOYMENT.md)
- [Backup and restore](/Users/macbook/Documents/Developer/php/web-cms/ops/BACKUP-RESTORE.md)
- [WordPress migration rehearsal](/Users/macbook/Documents/Developer/php/web-cms/ops/MIGRATION-REHEARSAL.md)
