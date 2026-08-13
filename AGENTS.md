# AGENTS.md

Headless CMS for **PN Tanah Grogot** (Indonesian district court). Two apps in one repo: `backend/` (Laravel 12) and `frontend/` (Next.js 16). Deployed to cPanel shared hosting via the in-repo Updater subsystem and tar release artifacts.

## Stack (versions verified from manifests)

- **Backend**: PHP **8.3+**, Laravel **12.60+**, Filament **v4**, Sanctum **v4**, Livewire 3, PHPUnit **11**, Laravel Pint, Larastan 3. `mews/purifier` for HTML sanitization.
- **Frontend**: Next.js **16**, React **19**, TypeScript 5, Tailwind **v4**, shadcn/ui 4, TipTap 3, Vitest 3, Bun 1.3+. No Vite — Next.js only.
- **DB**: SQLite (local + tests) / MySQL 8 (prod).
- **Auth**: Sanctum bearer tokens for admin SPA; **HMAC-signed** server-to-server reads on public API.

## Commands that save 30 minutes if you know them

### Backend (`cd backend`)

```bash
composer setup                          # full first-time bootstrap (install, key, migrate, bun, build)
composer dev                            # 4 procs via concurrently: php -S :8000, queue:listen, pail logs, vite
                                        #   → app at :8000, admin at :8000/admin, frontend at :3000
composer test                           # runs ops/scripts/preflight.sh THEN php artisan test
php artisan test --testsuite=Unit       # Unit only
php artisan test --filter=PostTest      # one test class
./vendor/bin/pint                       # style fixer
./vendor/bin/phpstan analyse            # static analysis
```

`composer dev` is the one-stop local dev command. Do not start `php artisan serve` separately — it conflicts with the script's `php -S localhost:8000 server.php`.

### Frontend (`cd frontend`)

```bash
bun install
bun run dev                             # next dev on :3000
bun run build                           # default build
bun run build:cpanel                    # webpack mode for cPanel target
bun run build:validation                # CI=1 + CI_ALLOW_EMPTY_CMS_PRERENDER=1 (no live backend)
bun run build:release                   # build-ledger reset + webpack build + secret scan
bun run test                            # vitest run (no watch by default)
bun run typecheck                       # tsc --noEmit
bun run lint
bun run check:client-boundary           # verify 'use client' directives are correct
bun run check:isr-manifest              # verify ISR revalidation config
bun run scan:secrets                    # scan for leaked secrets in build output
bun run budget:status                   # inspect build size ledger
```

### Repo-root pre-commit hook (opt-in)

```bash
git config core.hooksPath .githooks     # catches package.json edits without bun.lock regen
```

CI enforces `bun install --frozen-lockfile`; the hook mirrors that locally.

## Architecture — the non-obvious parts

### Three frontend API clients (not one)

`frontend/src/lib/`:
- `cms-client.ts` — **server-side**, signed reads against `/api/v1/public/*` using `BACKEND_API_SHARED_SECRET`.
- `cms-browser-client.ts` — browser-side public reads (no secret).
- `cms-admin-client.ts` — admin SPA, Sanctum bearer token, against `/api/v1/admin/*`. All calls funnel through `adminRequest()`.

Do not bypass these to fetch directly — they encode the auth + transport + error contract.

### Two different backend base URLs with different suffixes

- `NEXT_PUBLIC_BACKEND_API_BASE_URL` — browser-visible. Suffix **`/api/v1`** (admin/auth paths).
- `BACKEND_API_BASE_URL` — server-only. Suffix **`/api/v1/public`**.

Swapping these or unifying them breaks the signed-read path. Build-time vs runtime: `NEXT_PUBLIC_*` is baked at build, the server var is read at Node startup.

### Public API is signed, not anonymous

`/api/v1/public/*` runs through the `api.signature` middleware — Next.js server signs requests with `API_SHARED_SECRET` (matches `BACKEND_API_SHARED_SECRET` on frontend). Public endpoints are still publicly accessible via the Filament-managed cache layer, but server-to-server reads must sign or the backend rejects them. Local dev can skip when backend allows it; prod requires a real value.

### Admin roles (middleware tiers)

`admin.role:admin_it` — full IT admin (destructive ops: delete, sync, deploy, RSS sync).
`admin.role:admin_staff` — content staff (edit, upload, manage own resources).
Routes without either are open to any authenticated admin. Check `routes/api.php` for per-route tier before changing authorization.

### Updater subsystem (sealed — ~13k LOC, ~45% of backend code)

`backend/app/Services/Updater/` — self-deployment cutover system. Swaps the CMS's own backend + frontend trees from signed GitHub releases via Filament `CutoverControl` page + `/admin/cutover/*` routes.

- **Sealed subsystem**: no new features, no file-splitting refactors without full deploy-pipeline testing. See `backend/app/Services/Updater/README.md` for the dependency map and `docs/adr-001-updater-scope.md` for the ongoing evaluation of simpler deploy alternatives.
- **Gated by `UPDATER_ENABLED` env var.** Set `false` in dev/test (see `phpunit.xml`).
- V1 still coexists with V2 via `Updater/LegacyInterop.php`.
- Trust surface includes filesystem rename/symlink, `exec()` for tar verification, GitHub fetch, Symfony `Process`. Don't edit casually.
- Full ops doc: `ops/UPDATE-SYSTEM.md`.

### WordPress importer (fossilized migration, still wired)

`backend/app/Support/Imports/WordPressRestImporter.php` + `WordPress/` sub-importers (`WordPressPostImporter`, `WordPressMediaImporter`, `WordPressImportContext`, `WordPressUserResolver`, ~1,850 LOC total) + admin REST routes at `/api/v1/admin/wordpress-import/*` + CLI commands under `wordpress:*`. Touches `Post`, `MediaFile`, `User` directly. Rehearsal runbook: `ops/MIGRATION-REHEARSAL.md`.

### Post taxonomy is relational (pivot tables)

`Post` has `belongsToMany` relations to `Category` and `Tag` via `post_category` and `post_tag` pivot tables (migrations `2026_08_12_000001` through `000003`). The legacy `categories_json` / `tags_json` columns have been **dropped**. Taxonomy is synced via `Post::syncTaxonomy(array $categoryNames, array $tagNames)`, which first-or-creates rows by name.

## Testing — must-know quirks

- `phpunit.xml` forces **SQLite in-memory** + array caches + `APP_ENV=testing` + `BCRYPT_ROUNDS=4`. Dev `.env` is **not** used by tests.
- Test secrets injected by `phpunit.xml`: `API_SHARED_SECRET=testapikey`, `ADMIN_INITIAL_PASSWORD`, `STAFF_INITIAL_PASSWORD`. Don't override.
- `PUBLIC_DISK_ROOT=storage/framework/testing/public` — test file uploads land here, not in `public/storage`.
- `composer test` runs `preflight.sh` first, which **deletes `bootstrap/cache/*.php`** to prevent a stale local config leaking into the SQLite test run.
- **Never use `php artisan optimize:clear`** when DB may be down — it calls `cache:clear` which hits the DB store and fails. Use the four specific clears: `config:clear`, `route:clear`, `view:clear`, `event:clear`. (See `ops/scripts/preflight.sh`.)
- Frontend tests co-located as `*.test.ts(x)`. Setup in `vitest.config.ts` + `vitest.setup.tsx`.
- CI never sets `CI_ALLOW_EMPTY_CMS_PRERENDER=1` in release builds — that gate is **validation-CI only**. Release builds must reach a live backend or fail closed.

## Conventions that differ from defaults

- **Backend HTTP entry in dev**: `php -S localhost:8000 server.php` (via `composer dev`), not `php artisan serve`. Both work but `composer dev` orchestrates the rest.
- **Session encryption is ON** (`SESSION_ENCRYPT=true`).
- **Filesystem disk default `public`** — uploaded files land in `storage/app/public/`, served via the `storage:` link.
- **Signed preview URLs**: `/api/v1/public/previews/{posts,pages}/*` use Laravel `signed` middleware for time-limited draft access.
- **Frontend uses `server-only` package** to enforce server/client boundary at build time — never import server-only modules from a `'use client'` file.
- **Implementation plans live at repo root as `plan-*.md`**, not in a `plan/` directory. Examples: `plan-audit-2026-08-09.md`, `plan-remediation-2026-08-09.md`.
- **Dated audits under `docs/audit-YYYY-MM-DD/`** — `docs/INDEX.md` lists them. Read the most recent before major changes.
- **Filament `filament:upgrade` runs after every `composer dump-autoload`** (post-autoload-dump hook). Expected, not an error.

## Where things live (load-bearing paths only)

| Path | What |
|------|------|
| `backend/routes/api.php` | All API routes; role middleware declared per-route |
| `backend/app/Services/Updater/` | Updater V1 + V2 (deployment subsystem) |
| `backend/app/Support/Imports/WordPressRestImporter.php` | WordPress migration importer |
| `backend/app/Support/AdminAccess.php` | Role-check helper used across controllers |
| `backend/app/Filament/Resources/` | Admin UI resources (Filament v4) |
| `frontend/src/lib/cms-{client,browser-client,admin-client}.ts` | The three API clients |
| `frontend/src/lib/cms-types.ts` + `cms-admin-types.ts` | Hand-maintained TS mirror of Laravel API responses; wire shapes pinned by contract tests in `backend/tests/Feature/Api/V1/Contract/` — if a contract test fails, the API changed, update BOTH sides |
| `frontend/next.config.ts` | Build/runtime config including `backendOrigin()` |
| `ops/scripts/cpanel-{preflight,package,deploy,split-packages}.sh` | cPanel release pipeline |
| `ops/{DEPLOYMENT,ENVIRONMENT,BACKUP-RESTORE,CPANEL_DEPLOYMENT,UPDATE-SYSTEM,MIGRATION-REHEARSAL}.md` | Ops runbooks |
| `VERSION` | Single-source version string; release workflow validates against it |
| `.github/workflows/{backend,frontend,build-bootstrap,release}.yml` | CI + release pipelines |

## Gotchas

- **Two secret types, must differ**: `BACKEND_API_SHARED_SECRET` (runtime, server-to-server reads) and `BACKEND_API_BUILD_SHARED_SECRET` (release builds only, **exactly 64 hex chars**). Select via `BACKEND_API_KEY_ID` (`runtime` | `build-v1`). Wrong combo = signed-read failures in prod.
- **`composer test` deletes `bootstrap/cache/`** before running — don't run it while a dev server is mid-request.
- **Graphify knowledge graphs are present** at `graphify-out/`, `graphify-out-backend/`, `graphify-out-frontend/`. Use `/graphify query "..."` before deep code exploration; rebuild with `/graphify <path> --update` after edits.
- **Release artifacts at repo root** (`web-cms-v*.tar.gz`, `.zip`, `.sha256`) are output of the release workflow, not source. Don't edit or commit them manually.
- **Multiple tool-specific config dirs are tool-managed** — don't edit by hand: `.claude/`, `.kilocode/`, `.cursorrules`, `.windsurfrules`, `.opencode.json`, `.codex/`, `.serena/`, `.agent/`, `.agents/`, `.planning/`, `.insforge/`. Read CLAUDE.md or `.cursorrules` only if you're using that specific tool.

## Other instruction files (read if relevant)

- `CLAUDE.md` — MCP-first workflow guide for Claude Code users (`code-review-graph`, `mem0`, `context7`).
- `.claude/COMMON_MISTAKES.md` — known foot-guns (referenced from `CLAUDE.md`).
- `DESIGN.md` — visual system contract (colors, typography, spacing, components).
- `ops/README.md` — ops index.
- `prd.md` — historical product requirements (background only).

<!-- INSFORGE:START -->
## InsForge backend

This project uses [InsForge](https://insforge.dev): an all-in-one, open-source Postgres-based backend (BaaS) that gives this app a database, authentication, file storage, edge functions, realtime, an AI model gateway, and payments through one platform.

- **Project:** **web-cms** (API base `https://s92szzd3.ap-southeast.insforge.app`)
- **Skills:** these InsForge skills are installed for supported coding agents. Reach for them before implementing any InsForge feature instead of guessing the API:
  - `insforge`: app code with the `@insforge/sdk` client (database CRUD, auth, storage, edge functions, realtime, AI, email, and Stripe payments).
  - `insforge-cli`: backend and infrastructure via the `insforge` CLI (projects, SQL, migrations, RLS policies, storage buckets, functions, secrets, payment setup, schedules, deploys).
  - `insforge-debug`: diagnosing failures (SDK/HTTP errors, RLS denials, auth and OAuth issues) and running security or performance audits.
  - `insforge-integrations`: wiring external auth providers (Clerk, Auth0, WorkOS, Better Auth, etc.) for JWT-based RLS, or the OKX x402 payment facilitator.
  - `find-skills`: discovering additional skills on demand.
- **Credentials:** app code reads keys from `.env.local`; the CLI reads `.insforge/project.json`. Never hardcode or commit keys.

Key patterns:

- Database inserts take an array: `insert([{ ... }])`.
- Reference users with `auth.users(id)`; use `auth.uid()` in RLS policies.
- For storage uploads, persist both the returned `url` and `key`.
<!-- INSFORGE:END -->
