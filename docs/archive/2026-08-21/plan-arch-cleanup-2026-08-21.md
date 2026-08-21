# Architecture Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the dead API-codegen layer, fix stale auth docs, and add a CI secret-scan guard — the actionable items from the 2026-08-21 architecture review (WordPress importer extraction deliberately excluded).

**Architecture:** Pure deletion + docs + one small CI workflow. No runtime code changes. Contract tests in `backend/tests/Feature/Api/V1/Contract/` remain the single source of truth for the API↔TS wire shape.

**Tech Stack:** Bun 1.3+, Composer 2, GitHub Actions (gitleaks-action@v2).

---

## Operator prerequisites (NOT code — cannot be done in this plan)

AUD-01 (Critical) requires human action on the production side, listed here so it is not lost:

1. Rotate `UPDATER_GITHUB_TOKEN`, `API_SHARED_SECRET`, `API_BUILD_SHARED_SECRET`, `HONCHO_API_KEY`, and the prod DB password.
2. Create a real local dev `.env` from `.env.example` (`APP_ENV=local`, SQLite, `UPDATER_ENABLED=false`) — never copy prod values again.

Task 6 adds the CI guard (AUD-01 fix item 4); the rotation itself is operator-only.

---

### Task 1: Delete the dead frontend API-codegen layer

6,566 LOC generated file with **zero importers** (verified: only `frontend/tsconfig.tsbuildinfo` — a build cache — references it). Round-10 deferred codegen but left the artifact and toolchain. Hand-maintained types (`cms-types.ts`, `cms-admin-types.ts`) + contract tests stay as the single source of truth.

**Files:**
- Delete: `frontend/src/lib/api-types-generated.ts`
- Delete: `frontend/scripts/gen-api-types.mjs`
- Modify: `frontend/package.json` (remove `gen:api-types` script at line 20 and `openapi-typescript` devDep at line 69)

- [ ] **Step 1: Confirm zero source importers (guard before delete)**

Run from `frontend/`:
```bash
grep -rn "api-types-generated" src/ --include="*.ts" --include="*.tsx" | grep -v "\.test\."
```
Expected: **empty output**. If any line appears, STOP — the file has live consumers; do not delete.

- [ ] **Step 2: Delete the files**

```bash
git rm frontend/src/lib/api-types-generated.ts frontend/scripts/gen-api-types.mjs
```

- [ ] **Step 3: Remove the script and devDep from package.json**

In `frontend/package.json`, delete these two lines:
```json
    "gen:api-types": "node scripts/gen-api-types.mjs",
```
and:
```json
    "openapi-typescript": "^7.13.0",
```

- [ ] **Step 4: Regenerate lockfile**

Run from `frontend/`:
```bash
bun install
```
Expected: `bun.lock` diff removes `openapi-typescript`, exit 0.

- [ ] **Step 5: Verify nothing breaks**

Run from `frontend/`:
```bash
rm -f tsconfig.tsbuildinfo   # drop stale cache referencing the deleted file
bun run typecheck && bun run lint && bun run test
```
Expected: all three pass.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/api-types-generated.ts frontend/scripts/gen-api-types.mjs frontend/package.json frontend/bun.lock
git commit -m "chore(frontend): remove dead API codegen layer (6.5k LOC, zero importers)"
```

---

### Task 2: KEEP scramble + committed OpenAPI spec (plan correction)

**Status: REVISED — no code change.** The plan premise (scramble has no consumers) was wrong: `.github/workflows/backend.yml:156-157` runs a committed-spec drift check (`php artisan scramble:export` then `git diff --exit-code` on `backend/storage/api-specs/openapi.json`). The spec is a living, CI-enforced API contract document; only the frontend codegen consumer (Task 1) was dead.

**Files:** none modified.

- [x] **Step 1: Guard fired.** The plan's grep omitted CI; a sweep including `.github/workflows/` found the drift gate. Per the plan's own guard logic, keep `dedoc/scramble`.
- [x] **Step 2: No change.** Keep `dedoc/scramble` devDep, the `scramble:export` composer script (human convenience for regenerating the spec before pushing), committed `backend/storage/api-specs/openapi.json`, and the CI drift check.
- [x] **Step 3: Documented.** Rationale recorded here; a future "adopt generated types" effort can re-add openapi-typescript to consume this same spec.

---

### Task 3: Fix the auth description in AGENTS.md

AGENTS.md claims bearer tokens; actual auth is Sanctum **stateful SPA cookie sessions** (`web` middleware group on `v1/admin`, CSRF handshake at `/sanctum/csrf-cookie`, `X-XSRF-TOKEN` header — see `frontend/src/lib/cms-admin/core.ts` and `backend/routes/api.php`).

**Files:**
- Modify: `AGENTS.md` lines 10 and 62

- [ ] **Step 1: Fix the stack line (line 10)**

Replace:
```markdown
- **Auth**: Sanctum bearer tokens for admin SPA; **HMAC-signed** server-to-server reads on public API.
```
with:
```markdown
- **Auth**: Sanctum stateful SPA cookie sessions for admin API (`web` middleware + CSRF via `/sanctum/csrf-cookie`); **HMAC-signed** server-to-server reads on public API.
```

- [ ] **Step 2: Fix the client description (line 62)**

Replace:
```markdown
- `cms-admin-client.ts` — admin SPA, Sanctum bearer token, against `/api/v1/admin/*`. All calls funnel through `adminRequest()`.
```
with:
```markdown
- `cms-admin-client.ts` — admin SPA barrel over `cms-admin/*` submodules; Sanctum cookie session + CSRF, against `/api/v1/admin/*`. All calls funnel through `adminRequest()`.
```

- [ ] **Step 3: Sweep for other stale bearer claims**

```bash
grep -rni "bearer" AGENTS.md CLAUDE.md docs/api.md .claude/*.md
```
Expected: no remaining admin-auth bearer claims. Matches on unrelated topics are fine; fix any other admin-auth description the same way.

- [ ] **Step 4: Commit**

```bash
git add AGENTS.md
git commit -m "docs: correct admin auth to Sanctum SPA cookie sessions, not bearer tokens"
```

---

### Task 4: Rewrite .claude/ARCHITECTURE_MAP.md

Current map is dated 2026-04-25 and wrong: missing `backend/` prefix, a "Breeze?" guess, stale route list, and a CSRF snippet contradicting the real transport. Rewrite structural, not enumerative — directory shape + key files only, so it rots slower.

**Files:**
- Overwrite: `.claude/ARCHITECTURE_MAP.md`

- [ ] **Step 1: Replace the whole file content**

```markdown
# Architecture Map

**File locations and project structure** — structural, not enumerative.
Per-endpoint truth: `backend/routes/api.php`. Per-command truth: `AGENTS.md`.

---

## Repository layout

```
web-cms/
├── backend/                          # Laravel 12 (PHP 8.3+) — API + Filament admin
│   ├── app/
│   │   ├── Http/Controllers/Api/V1/
│   │   │   ├── Public/               # Signed read-only public endpoints
│   │   │   ├── Admin/                # Sanctum + role-gated CRUD
│   │   │   └── Auth/                 # login / logout / me (stateful SPA session)
│   │   ├── Filament/                 # Pages (SiteSettings, CutoverControl) + Resources
│   │   ├── Models/ · Policies/ · Observers/
│   │   ├── Services/                 # Domain services (Integrations/, Scan/, …)
│   │   └── Support/                  # AdminRole, SafeOutboundUrl, Imports/WordPress/
│   ├── routes/api.php                # ALL API routes; role middleware declared per-route
│   └── packages → ../packages        # via composer path repos
├── packages/updater/                 # Sealed self-deploy subsystem (ADR-001), UPDATER_ENABLED-gated
├── frontend/                         # Next.js 16 (React 19, TS, Tailwind v4)
│   └── src/
│       ├── app/                      # public site + app/cms/dashboard/* (admin SPA)
│       ├── components/               # components/cms/* (admin UI) + public components
│       ├── contexts/auth-context.tsx # Auth provider (login/logout via admin client)
│       └── lib/                      # API clients + transport (see below)
├── ops/                              # Runbooks + cpanel-{preflight,package,deploy,split-packages}.sh
└── .github/workflows/                # backend, frontend, build-bootstrap, release (+ secret-scan)
```

## Frontend API layer (`frontend/src/lib/`)

Three clients, one transport — do not fetch directly:

- `cms-client.ts` — server-side signed reads (`BACKEND_API_SHARED_SECRET`) → `/api/v1/public/*`
- `cms-browser-client.ts` — browser public reads (unsigned)
- `cms-admin-client.ts` — barrel over `cms-admin/*`; cookie-session admin calls → `/api/v1/admin/*`
- `cms-transport.ts` — shared request/signing/error core used by the above
- `cms-types.ts` + `cms-admin-types.ts` — hand-maintained API wire types,
  pinned by contract tests in `backend/tests/Feature/Api/V1/Contract/`.
  If a contract test fails, the API changed — update BOTH sides.

## Auth pattern (admin SPA)

1. `POST /sanctum/csrf-cookie` (stateful `web` middleware) → sets `XSRF-TOKEN` cookie
2. `POST /api/v1/auth/login` with `X-XSRF-TOKEN` header → server session cookie
3. Every `adminRequest()` call sends credentials + `X-XSRF-TOKEN` (see `cms-admin/core.ts`)

No bearer tokens. Public server-to-server reads are HMAC-signed (`api.signature` middleware).

---

**Last Updated**: 2026-08-21
```

- [ ] **Step 2: Sanity-check a cheaply verifiable claim**

```bash
ls backend/app/Http/Controllers/Api/V1/ && ls frontend/src/app/cms/dashboard/ | head -5
```
Expected: `Admin  Auth  Public` and dashboard sections (`posts`, `pages`, …) — matches the map.

- [ ] **Step 3: Commit**

```bash
git add .claude/ARCHITECTURE_MAP.md
git commit -m "docs: rewrite architecture map — match actual backend/ layout and cookie auth"
```

---

### Task 5: Add the re-evaluation trigger note to ADR-001

ADR-001 Option C is executed; the doc already contemplates simpler alternatives. Pin the trigger so it is a scheduled decision, not folklore.

**Files:**
- Modify: `docs/adr-001-updater-scope.md` (append at end)

- [ ] **Step 1: Append the trigger block**

Append exactly:
```markdown

---

## Re-evaluation trigger (added 2026-08-21)

Re-evaluate Option B (git-pull deploy, deletes the whole subsystem) when either:
- the cPanel plan is renewed or changed — ask the host whether SSH/git access is
  available on any tier before renewing; or
- a second deployment target appears that has shell access.

Until then the package stays sealed: no features, no file-splitting refactors
(see `packages/updater/src/README.md` dependency map).
```

- [ ] **Step 2: Commit**

```bash
git add docs/adr-001-updater-scope.md
git commit -m "docs(adr-001): pin updater re-evaluation triggers (hosting renewal, SSH availability)"
```

---

### Task 6: Secret-scan guard (REVISED — existing coverage found)

**Status: REVISED — no new workflow.** The plan premise was wrong: `.github/workflows/backend.yml:115-116` already runs `gitleaks/gitleaks-action` (full-SHA pinned `83373cf2… # v2.3.7`) on every push/PR with the `pull-requests: read` permission (commit `7a2f893`). The add-then-duplicate cycle: `0d01401` added the standalone workflow + allowlist; quality review found the redundancy; `8d68c66` deleted the workflow.

**Net result:**
- Keep: `.gitleaks.toml` (root allowlist — auto-loaded by the existing backend.yml gitleaks step; ignores the committed test fixtures: `phpunit.xml`, `*.test.ts(x)`, `tests/`, `.env*.example`). This was the missing piece — the existing scan previously had no allowlist.
- Deleted: `.github/workflows/secret-scan.yml` (fully redundant with the backend.yml step; avoids triple-scan per event).
- Outstanding operator item from the review: if the repo is private, gitleaks-action needs a `GITLEAKS_LICENSE` secret (pre-existing exposure, not introduced here).

---
### Task 7: Full verification sweep

- [ ] **Step 1: Backend suite**

Run from `backend/`:
```bash
composer test
```
Expected: preflight OK, full suite green (contract tests included — proves Tasks 1-2 broke nothing).

- [ ] **Step 2: Frontend suite + build**

Run from `frontend/`:
```bash
bun run typecheck && bun run lint && bun run test && bun run build:validation
```
Expected: all pass; build does not reference deleted files.

- [ ] **Step 3: Final commit (only if verification surfaced fixes)**

Otherwise nothing to commit.

---

## Self-review notes

- **Scope:** every 2026-08-21 review item covered except the WordPress importer (excluded by request) and AUD-01 rotation (operator-only, listed as prerequisites).
- **AUD-07 CSP `unsafe-inline`:** intentionally not in this plan — accepted-risk TODO already documented at `frontend/next.config.ts:37-39`; a nonce-based policy needs its own plan with live header verification.
- **Rollback:** every task is an independent commit; `git revert <sha>` per task.
- After execution, archive per convention: `ops/scripts/archive-plan.sh`.