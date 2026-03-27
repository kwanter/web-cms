# Secrets Scan Results

**Generated**: 2026-03-27
**Phase**: 2 — Cross-Cutting Static Checks

---

## Hardcoded Secrets Scan

### Pattern Scan Results

| Pattern | Files Found | Verdict |
|---------|-------------|---------|
| `AKIA` (AWS keys) | None in source | PASS |
| `sk-` (OpenAI keys) | None | PASS |
| `ghp_` (GitHub tokens) | None | PASS |
| `xox[bp]-` (Slack tokens) | None | PASS |
| `-----BEGIN` (Private keys) | `SecurityAuditService.php` (regex pattern only) | PASS |
| `password` literal | Only in validation rules, form labels, config env() calls | PASS |
| `secret` literal | Only in `env('AWS_SECRET_ACCESS_KEY')` calls in config files | PASS |
| `token` literal | Only in `remember_token` (standard Laravel), `SecurityAuditService.php` (regex patterns) | PASS |

**Verdict**: No hardcoded secrets found in source code. All secrets reference `env()` calls.

---

## .env File Exposure

| Check | Result |
|-------|--------|
| `.env` tracked in git? | **NO** — `git ls-files '*.env'` returns empty |
| `.env.example` tracked? | YES (expected) |
| `.env` in `.gitignore`? | YES |
| APP_KEY in git history? | **NO** — `git log -p --all -S 'APP_KEY' -- '*.env'` returns empty |

**Verdict**: PASS — No secret exposure via git.

---

## Large File Detection

**Status**: PASS — No files >1MB found outside vendor/node_modules/.git/.next.

---

## Sensitive Data in Logs

**Status**: Not checked — `backend/storage/logs/` not inspected (directory may be empty in dev).
**Recommendation**: Add log sanitization check to CI pipeline.

---

## TODO/FIXME/HACK Inventory

**Status**: PASS — No `TODO`, `FIXME`, `HACK`, or `XXX` markers found in `backend/app/` or `frontend/src/`.
