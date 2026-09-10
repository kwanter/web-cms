# Implementation Plan: Signed-Protocol Unification + Cache Triage Documentation (ADR-004)

## Objective

Reduce the operational cost of the dual-credential HMAC design (audit finding P1) without weakening security and without replacing the proven Node transport:

1. **Unify signing to one keyed canonical protocol**: both credentials (`runtime`, `build-v1`) identified by `X-API-Key-Id`; legacy key-less runtime canonical string becomes a deprecated compatibility path.
2. **Document the two-tier cache as intentional** (Laravel 60s versioned response cache + Next.js Full Route Cache) and ship a stale-page triage runbook, ending the "which cache is stale" debugging tax.
3. Record all of it in `docs/adr-004-signed-protocol-cache-tiers.md` — **operator approval of the ADR is a hard gate before any code step**.

## Scope

**In:**
- `docs/adr-004-signed-protocol-cache-tiers.md` (new ADR; **adr-003 is already taken by CSP**).
- `backend/app/Http/Middleware/ValidateApiSignature.php` + `backend/app/Support/ApiSignature/*`: accept `X-API-Key-Id: runtime` (maps to runtime secret, all methods, ±300s window); legacy absent-key-id requests still verify (deprecated, removal gated).
- `frontend/src/lib/cms-transport.ts` (+ tests): always send `X-API-Key-Id`; new `keyId`-carrying runtime canonical builder; legacy builder retained behind the compat window.
- `ops/CACHE-TRIAGE.md` (new runbook): stale-page diagnosis across Laravel cache / Next FRC / CDN; how to bump `public:cache:version` via `PublicCacheInvalidator`; `bun run check:isr-manifest` usage.
- Backend signature tests + frontend `cms-transport.test.ts` / `cms-transport.build-v1.test.ts`.

**Out:**
- Removing `build-v1`, the build ledger, or the Node `http/https` transport — explicitly rejected: the transport docstring records that Next fetch-cache key instability with HMAC headers was already fought once (`cms-transport.ts:1-28`); re-fighting it is negative value.
- Any change to secrets, windows (±300s / −120/+30s), or `hash_equals` verification.
- `CachesPublicResponses` / `PublicCacheInvalidator` mechanics (60s versioned TTL stays; only documented).

## Context (self-contained)

Headless CMS, `backend/` (Laravel 12.60, PHP 8.3+) + `frontend/` (Next 16, Node runtime). Public reads (`/api/v1/public/*`) are HMAC-signed server-to-server: Next server signs with `BACKEND_API_SHARED_SECRET` (runtime) or `BACKEND_API_BUILD_SHARED_SECRET` (release builds, exactly 64 hex, GET-only, query-integrity-bound via canonical query). Backend verifies in `ValidateApiSignature` — currently the **runtime** protocol is the legacy key-less form `timestamp.METHOD.path.sha256(body)`; only `build-v1` sends a key id. Unknown non-empty key ids are rejected; production validates the full credential pair (both 64-hex, distinct) before any request authenticates.

**Why this is safe to ship:** the Updater deploys backend + frontend from the **same release artifact** (one cutover swaps both trees). So a paired release can switch both sides at once; the legacy key-less path is kept for exactly one release cycle as rollback insurance (a failed cutover may leave the old frontend running against the new backend until rollback completes).

Key files:
- `backend/app/Http/Middleware/ValidateApiSignature.php` (172 LOC) — key-id branch, windows, canonical strings, production pair validation.
- `frontend/src/lib/cms-transport.ts` (850 LOC) — `resolveCredential()`, `buildRuntimeCanonicalString()`, `buildBuildV1CanonicalString()`, `signAttempt()`; `X-API-Key-Id` header emitted only for build-v1 today (`headers` assembly ~line 409-417).
- Tests: `cms-transport.test.ts`, `cms-transport.build-v1.test.ts` (frontend); signature tests under `backend/tests/` (locate via `grep -rl ValidateApiSignature backend/tests`).
- Cache side (docs-only here): `backend/app/Http/Controllers/Concerns/CachesPublicResponses.php` (60s versioned keys), `backend/app/Services/Cache/PublicCacheInvalidator.php`, `frontend/next.config.ts` headers, ISR checks via `bun run check:isr-manifest`.

## Dependencies

- **Hard gate (pre-code):** operator approves ADR-004. Plan execution stops after step 1 until approval.
- **Merge order: 2nd of 3.** Independent of plan 1's files, but sequenced after it to keep one refactor in flight; must precede plan 3 so cache semantics are frozen before the pivot migration.

## Files / Areas Likely Affected

| File | Change |
|------|--------|
| `docs/adr-004-signed-protocol-cache-tiers.md` | **New** — decision record |
| `backend/app/Http/Middleware/ValidateApiSignature.php` | Accept `runtime` key id; mark legacy branch `@deprecated` with removal note |
| `backend/app/Support/ApiSignature/*` | Possibly a `KeyId` enum/constant (`runtime` \| `build-v1`) |
| `frontend/src/lib/cms-transport.ts` | Always emit `X-API-Key-Id`; new keyed runtime canonical string; deprecate legacy builder |
| `frontend/src/lib/cms-transport.test.ts`, `cms-transport.build-v1.test.ts` | New-keyed-path tests; legacy-path tests kept until removal step |
| `backend/tests/**` signature tests | `runtime` key-id cases; legacy compat cases |
| `ops/CACHE-TRIAGE.md` | **New** runbook |
| `docs/INDEX.md`, `ops/README.md` | Index the new ADR + runbook |
| `AGENTS.md` gotcha on two secrets | Add one line: `runtime` key id now sent by frontend |

## Implementation Steps

1. **[GATE] Draft ADR-004** (documenter): options considered — (a) status quo, (b) keyed unification (recommended: one canonical format, `X-API-Key-Id: runtime|build-v1`, legacy accepted one release then removed), (c) drop build-v1 (rejected: build secret must stay distinct + bounded). Include cache-tier map and threat notes (replay within window remains accepted — unchanged from `ValidateApiSignature.php:159-162`). **Stop; wait for operator approval.**
2. Backend: extend `ValidateApiSignature` to treat `X-API-Key-Id: runtime` as runtime credential (same window, all methods); keep legacy absent-key-id path intact; unknown ids still 401. Add tests for all three id states.
3. Frontend: `resolveCredential()` returns keyId `"runtime"` for runtime kind; `signAttempt()` uses keyed canonical string for both kinds; header always emitted. Update/extend transport tests (success path, 401 path, build-v1 GET-only guard unchanged).
4. Cross-suite green: backend signature tests + contract tests + frontend transport tests.
5. **[RELEASE N]** Cutover release ships backend+frontend together (Updater swaps both trees). Verify signed reads in staging, then prod (health endpoint + one signed page render).
6. **[RELEASE N+1] Legacy removal** (separate commit/PR on same branch lineage): delete legacy branch in middleware + legacy builder in `cms-transport.ts` + their tests; ADR-004 status → accepted/implemented.
7. Runbook + index updates (can start at step 2).

## Acceptance Criteria

- Signed reads pass with: (a) new `runtime` key id, (b) legacy key-less (compat window), (c) `build-v1` — and 401 for unknown key ids.
- After step 6: no key-less acceptance path exists in backend; `grep -n "legacy" frontend/src/lib/cms-transport.ts` only matches comments/history notes.
- `bun run test frontend/src/lib/cms-transport*.test.ts` green; backend full suite green; PHPStan + Pint clean.
- ADR-004 exists, is indexed in `docs/INDEX.md`, and records the operator approval date.
- `ops/CACHE-TRIAGE.md` gives a decision tree that names all three cache tiers and the exact commands to inspect/flush each.

## Verification / Tests

```bash
cd backend && composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse
cd frontend && bun run typecheck && bun run test && bun run lint
# Staging signed-read smoke (after cutover):
curl -s -o /dev/null -w '%{http_code}' https://<staging>/api/v1/health   # 200
# Plus one rendered public page (exercises signed read end-to-end)
```

Legacy-removal release: rerun all of the above plus one manual admin login → preview mint → preview render (exercises signed preview path).

## Git

Branch: `feature/cache-transport-simplify`. Steps 2–5 = commits toward **Release N**; step 6 is its own commit merged only after prod cutover of Release N verified (do not sit unmerged for weeks — if Release N+1 slips, keep branch rebased).

## Integration Notes

- **Merge order: 2nd of 3** (after `plan/post-page-split.md`, before `plan/media-pivot-observer-removal.md`).
- File overlap with siblings: none of consequence (middleware + transport files are unique to this plan); the only shared file is potentially `routes/api.php`-adjacent test bootstrap — no conflicts expected.
- Ops dependency: step 5 requires a real cutover via `CutoverControl` — schedule with operator; do not bypass the Updater (`ops/UPDATE-SYSTEM.md`).
- Located at `plan/cache-transport-simplify.md` per operator instruction (2026-09-10); supersedes root `plan-*.md` convention this round.

## Delegation Strategy

| Step | Owner | Parallel batch | Why |
|------|-------|----------------|-----|
| 1 | documenter | A | ADR prose from plan context — isolated writing task, no code dependency |
| 2 | builder | – | Backend middleware — sequential, security-sensitive core |
| 3 | builder | B | Frontend transport — depends on step 2's canonical format decision (same builder keeps format consistent) |
| 4 | tester | B | Runs both suites in isolation, iterates failures — parallel with step 3 finish is false; run after 3 |
| 7 | documenter | C | Runbook drafting fully independent of protocol code |
| final | reviewer | – | Read-only security review of the full diff (signature crypto = reviewer's checklist domain per delegation policy) |

Batch A = step 1. Batch B = steps 3+4 (tester starts as transport code lands). Batch C = step 7 alongside steps 2–4. Removal step 6 repeats batch B shape in its own release window.
