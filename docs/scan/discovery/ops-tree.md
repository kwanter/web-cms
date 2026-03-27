# Ops Directory Tree

**Generated:** 2026-03-27

## Structure (Depth 2)

```
ops/
├── apache/
│   └── web-cms-vhost.conf.example
├── cron/
│   └── web-cms-scheduler.cron.example
├── scripts/
│   ├── config-audit.sh
│   ├── deploy-backend.sh
│   ├── deploy-frontend.sh
│   ├── env-validator.sh
│   ├── mysql-health-check.sh
│   ├── run-full-scan.sh
│   ├── secrets-scanner.sh
│   └── smoke-check.sh
├── supervisor/
│   └── backend-queue.conf.example
├── systemd/
│   ├── web-cms-backend.service.example
│   └── web-cms-frontend.service.example
├── BACKUP-RESTORE.md
├── DEPLOYMENT.md
├── ENVIRONMENT.md
├── MIGRATION-REHEARSAL.md
├── README.md
└── .DS_Store
```

## Directory Breakdown

### apache/
Apache virtual host configuration templates.

### cron/
Cron job scheduling templates for background tasks.

### scripts/
Operational shell scripts (9 scripts):

| Script | Purpose |
|--------|---------|
| `config-audit.sh` | Configuration auditing |
| `deploy-backend.sh` | Backend deployment automation |
| `deploy-frontend.sh` | Frontend deployment automation |
| `env-validator.sh` | Environment validation |
| `mysql-health-check.sh` | MySQL health monitoring |
| `run-full-scan.sh` | Full system scan runner |
| `secrets-scanner.sh` | Secrets detection scanner |
| `smoke-check.sh` | Post-deployment smoke tests |

### supervisor/
Supervisor process manager configuration templates.

### systemd/
Systemd service unit file templates.

## Documentation Files

| File | Purpose |
|------|---------|
| `BACKUP-RESTORE.md` | Backup and restore procedures |
| `DEPLOYMENT.md` | Deployment guide and runbook |
| `ENVIRONMENT.md` | Environment setup documentation |
| `MIGRATION-REHEARSAL.md` | Database migration procedures |
| `README.md` | Ops directory overview |
