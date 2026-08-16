# Plan: Clear 41 Dependabot advisories + leftover round-6 file (2026-08-15)

**Findings:** 39 real advisories (1 critical, 17 high, 19 moderate, 2 low) in backend devDeps
(axios 1.15.0 direct; shell-quote/nanoid/postcss/form-data/esbuild/follow-redirects transitives
of concurrently/vite/axios). All backend-only, all dev — no prod exposure. GitHub's 41 alerts
target backend/package-lock.json, a stale second lockfile (bun.lock is authoritative; only
docs mention the npm one). Plus: plan-architecture-remediation-round6-2026-08-15.md untracked.

## Tasks
1. cd backend && bun update (semver-safe) → axios 1.19.0, concurrently 9.2.4, vite 7.3.6+;
   transitive postcss/nanoid/esbuild/form-data/follow-redirects/shell-quote refresh. Gate: bun audit → 0.
2. Delete backend/package-lock.json; add it to .gitignore (prevents npm regen re-opening alerts);
   fix the two doc lines (ops/CPANEL_DEPLOYMENT.md:811,963, ops/DEPLOYMENT.md:197).
3. Close Dependabot PRs #21,22,26,45,46,47 (all edit the deleted lockfile) with supersede comment.
4. git mv plan-architecture-remediation-round6-2026-08-15.md docs/archive/2026-08-15/ + commit.
5. Gates: bun run build (vite), composer test (pre-push hook). Push → watch CI (both legs green)
   → verify Dependabot alerts → 0.

**Skipped:** laravel-vite-plugin 3.x (breaking, not advisory-driven); tailwindcss 4.3.3 (no advisory).
