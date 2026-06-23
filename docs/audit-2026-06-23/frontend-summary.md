# Frontend area summary — cPanel production-readiness audit 2026-06-23

Branch: `fix/audit-2026-06-23-frontend`
Lens: Does the frontend build correctly, ship cleanly in the cPanel package, and not leak secrets?

## Fixed

| ID | Severity | Finding | Commit |
|----|----------|---------|--------|
| CP-F01 | Medium | `frontend/src/lib/honcho.ts` instantiated a `@honcho-ai/sdk` client at module load (`workspaceId: 'web-cms-dev'`, `environment: 'local'`, `apiKey: HONCHO_API_KEY`). Imported only by `honcho-dev-memory.ts`, which was imported by nothing — dead code. Removed both files + the SDK dependency to eliminate latent runtime risk and package bloat. | `7a0376e` |
| CP-F04 | Low | `cpanel-package.sh` excluded `bun.lockb` (old binary bun lockfile format). Bun now uses text `bun.lock`, which ships correctly. Removed the dead exclude. | `8b74016` |

## Verified clean (no code change needed)

| ID | Check | Result |
|----|-------|--------|
| CP-F03 | Standalone server.js path | ✅ `next.config.ts:42` has `output: "standalone"`. Build emits `.next/standalone/server.js`. `cpanel-package.sh` flattens to `frontend/server.js`. Docs say "Startup file: server.js". Smoke test: server boots, returns HTTP 200 with all security headers. |
| CP-F04 | Lockfile hygiene | ✅ `bun.lock` (current text format) is the only lockfile; `package-lock.json` absent. CI uses `--frozen-lockfile` in all 3 workflows. Package ships `bun.lock` (runtime lockfile). |

## Known issue (documented, NOT fixed in this audit)

### CP-F02-1 — `cms-client.ts` lacks `server-only` guard (structural, not active leak)

**Status:** Known issue, deferred to follow-up. Not a deploy blocker.

**Finding:** `frontend/src/lib/cms-client.ts` reads `process.env.BACKEND_API_SHARED_SECRET` and signs requests via HMAC. The env var is **correctly NOT prefixed `NEXT_PUBLIC_`**, so the secret value is absent from the browser bundle — no active leak today. However, `cms-client.ts` is imported by 3 client components:

- `src/components/jadwal-sidang-widget.tsx` (`"use client"`)
- `src/components/rss-sidebar-widget.tsx` (`"use client"`)
- `src/components/rss-widget.tsx` (`"use client"`)

These widgets call `getJadwalSidang` / `getRssFeed` which require a signed request. In the browser, `process.env.BACKEND_API_SHARED_SECRET` resolves to `undefined`, so these calls **already fail at runtime** in the browser (the widgets are silently broken in production — they throw "Missing BACKEND_API_SHARED_SECRET").

**Risk:** One naive "fix" (renaming the env var to `NEXT_PUBLIC_BACKEND_API_SHARED_SECRET` to make the widgets work) would leak the shared secret to every visitor's browser — full server-to-server auth bypass. There is no `server-only` import guard to catch this regression.

**Why not fixed here:** The correct fix is to refactor the 3 widgets to fetch via internal Next.js API routes (server-side, which signs the request), not directly from the browser. That's a feature-level refactor that exceeds the deploy-readiness audit scope. Attempting `import "server-only"` in `cms-client.ts` would break the build (3 widgets fail to compile) — which would block the deploy.

**Follow-up recommendation:** Create `frontend/src/app/api/{jadwal-sidang,rss}/route.ts` internal endpoints that sign requests server-side, then update the 3 widgets to call those internal routes. After that, add `import "server-only"` to `cms-client.ts` to enforce the boundary at build time.

## Test gate (G1–G3)

- Frontend tests: **54 passed (12 files)**
- TypeScript: clean (`npx tsc --noEmit` — no output)
- Lint: 25 pre-existing warnings, 0 errors (baseline unchanged)
- Build: standalone build succeeds, `.next/standalone/server.js` emitted, smoke test HTTP 200

## Commits on branch

```
8b74016 chore(packaging): drop dead bun.lockb exclude (binary lockfile deprecated)
7a0376e chore(frontend): remove dead @honcho-ai/sdk and unused dev-memory module
```
