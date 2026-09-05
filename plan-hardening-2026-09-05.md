# Plan: Post-audit hardening 2026-09-05

**Status:** EXECUTED 2026-09-05 (T1: 8a178e2 + a24c17a · T2: 44563c1 · T3: fc5546d · release
v1.8.1 = 9eeb130 + tag, run 33969817068, build attempt-1 clean; docs sweep = this commit) ·
Refined 2× on 2026-09-05 after verification passes
**Input:** `docs/audit-2026-09-05/README.md` — delta audit, verdict: no new exploitable findings.
**Refinement changelog:** (1st) dep list pinned, Task 3 shrunk to two micro-assertions after
coverage verification, CSP extraction given a pure-function signature. (2nd) fix versions
verified against the advisories themselves; **three-list unification** — the sanitizer's
`ALLOWED_IFRAME_HOSTS` is a third hand-synced copy of the embed list and joins the single source;
docker smoke note for the sanitize-html bump; staff-user factory pattern named in Task 3.

## Objective

The next security pass starts from zero. Success criteria, one per task:

- [ ] **T1** `bun audit` reports zero prod-relevant advisories; dev-chain remainder recorded.
- [ ] **T2** ONE embed host list feeds the mapper validator, the sanitizer's iframe allowlist, AND
      CSP `frame-src`; a test fails if any drift. Vimeo embeds actually render.
- [ ] **T3** Unsigned `POST /api/v1/public/visitors` → 401 is pinned by a feature test; staff
      can-view-visitors intent pinned.
- [ ] **T4** All work committed in revertable, conventional commits; docs sweep held for operator.

## Assumptions and constraints

- Base: master `eb3ca35`. Tree holds uncommitted docs (6 files from another session +
  `docs/audit-2026-09-05/` + INDEX.md + this plan) — stage explicitly, never `git add -A`.
- Backend application source is audit-clean: T3 adds tests only, no source changes.
- Parked items stay parked (out-of-scope list). No scope creep into ADR-sealed territory.
- The one product-facing decision is T2's vimeo alignment; recommendation given there, reversible
  one-liner if the operator prefers no-vimeo.

## Task 1 — Prod dependency bump (~30 min)

Advisories, **verified against the advisory pages (not inferred from ranges)**:

- `sanitize-html@2.17.6` — GHSA-g8qq-57p8-ggw5, vulnerable `>=1.9.0 <=2.17.6`, **patched 2.17.7**.
  Attack: SMIL `attributeName="href"` makes the `values` attribute a URI-list; the sanitizer
  scheme-checks only the first flat URL, so `values="#safe;javascript:…"` smuggles script.
  **Only exploitable when SVG animation tags are permitted** — our `ALLOWED_TAGS` has no
  `animate`/`set`/`animateMotion`/`foreignObject`, so we are NOT exploitable (primary-source
  confirmation of the audit's inference). Corollary guard: never add SMIL tags to `ALLOWED_TAGS`.
- `@tiptap/core@3.30.0` — GHSA-cp6q-959q-f8rh, vulnerable `>=2.0.0-alpha.0 <3.30.4`, **patched
  3.30.4** (3.31.3 current). Attack: `mergeAttributes()` prototype pollution → ProseMirror DOM
  serializer `setAttribute`s inherited `src`/`onerror` — admin-editor surface only.

Exact package list, pinned from `frontend/package.json` (re-verify at execution) — all caret
ranges, so `bun update` within range suffices, no package.json edits:

```
@tiptap/core  @tiptap/pm  @tiptap/react  @tiptap/starter-kit
@tiptap/extension-{image,placeholder,table,table-cell,table-header,
                 table-row,text-align,text-style,youtube}        # all ^3.30.0 → 3.31.3
sanitize-html ^2.17.6 → ≥2.17.7   @types/sanitize-html ^2.16.1   lucide-react ^1.31.0 → 1.41.0
```

1. `cd frontend && bun update` + the 14 names → `chore(deps): bump tiptap, sanitize-html,
   lucide-react past advisories`.
2. `bun audit fix` (in-range dev-chain resolutions) → separate
   `chore(deps-dev): refresh dev resolutions past audit advisories`. Cross-major dev bumps, if
   any advisory demands one, go here too — dev-only, no runtime exposure.
3. Guard: CI enforces `bun install --frozen-lockfile`; enable the local mirror with
   `git config core.hooksPath .githooks` before editing.

**Risks:** tiptap minors may alter editor keyboard/toolbar behavior — admin-only; vitest + one
manual editor pass in `composer dev` covers it. Stale `.next/types` can fake typecheck failures
after a dep refresh (known foot-gun) — clear `.next/types` before believing one.
**sanitize-html-specific:** `next.config.ts:62` carries a
`serverExternalPackages: ["sanitize-html"]` workaround for a Turbopack/postcss hash-suffix
resolution bug **whose failure mode was docker-container-specific** — the bump changes
sanitize-html's dep tree, so beyond `build:validation`, smoke the docker dev stack once
(`docker compose up -d backend && docker compose logs backend | head`) before calling T1 done, if
the operator uses that stack. **Acceptance:** `bun audit` zero prod advisories; `bun run test /
typecheck / lint / build:validation` green; editor opens and saves a post manually.
**Rollback:** revert the two commits (package.json + bun.lock).

## Task 2 — ONE embed allowlist: sanitizer + mappers + CSP (~2 h)

**Problem, restated with the third list:** the same host allowlist exists three times by hand —
`EMBED_HOSTS` (`cms-mappers/shared.ts:39`), `ALLOWED_IFRAME_HOSTS`
(`lib/sanitize-html.ts:15`), and CSP `frame-src` (`next.config.ts:48`). The first two include
`player.vimeo.com`, frame-src doesn't — vimeo embeds pass both validators and are silently
frame-blocked. Any future provider addition must now hit three files; the drift tripwire must
cover all three.

**Decision (recommendation):** treat the shared list as the product allowlist and generate
frame-src from it — vimeo embeds become actually renderable, restoring what the two existing
lists already promise. If the operator prefers no-vimeo, delete `player.vimeo.com` from the
shared list instead; the structure is identical either way.

Files and exact shape:
- **new** `frontend/src/lib/embed-hosts.ts` —
  `export const EMBED_HOSTS: ReadonlySet<string>` with the AUD-36 doc comment moved from
  shared.ts. **Zero imports** (consumed at build time by next.config).
- `frontend/src/lib/cms-mappers/shared.ts` — import/re-export from it; `safeRemoteUrl` and
  `isEmbedHost` signatures unchanged.
- `frontend/src/lib/sanitize-html.ts` — replace the local `ALLOWED_IFRAME_HOSTS` Set (lines
  15–21) with an import of `EMBED_HOSTS`. **Scheme policy stays local and unchanged:** the
  sanitizer keeps its own https-only + URL-parse check in `isAllowedIframeSrc` and its
  `exclusiveFilter`; only the host LIST is shared. Note the intentional semantic difference:
  the sanitizer enforces https-only iframes while `safeRemoteUrl` admits http(s) with
  `allowRelative` — do not "unify" those behaviors, only the list.
- **new** `frontend/src/lib/csp-headers.ts` — move `contentSecurityPolicy()` AND `backendOrigin()`
  out of `next.config.ts` verbatim, with one signature change:
  `export function contentSecurityPolicy(isProduction: boolean): string` — pure function; the
  env read stays in `next.config.ts`, which passes `IS_PRODUCTION`. frame-src is generated from
  `EMBED_HOSTS` (`https://` + host, sorted for stable snapshots).
- `frontend/next.config.ts` — import `contentSecurityPolicy` from the new module; delete moved
  code (same pattern as the existing `./src/lib/api-config` import).
- **new** `frontend/src/lib/csp-headers.test.ts` — the drift tripwire:
  1. parse the `frame-src` directive from `contentSecurityPolicy(false)` and `(true)`;
  2. assert every `EMBED_HOSTS` entry appears as `https://<host>`;
  3. assert frame-src has no host outside `EMBED_HOSTS` (reverse drift);
  4. assert `player.vimeo.com` present (the behavior fix this task exists for).
- **extend** `frontend/src/lib/sanitize-html.security.test.ts` (already exists) — one case: a
  `player.vimeo.com` iframe survives sanitization (pins the sanitizer↔shared-list identity
  behaviorally, not just structurally).

**Risks:** importing more `src/lib` into `next.config.ts` — mitigated by embed-hosts.ts having no
imports; `bun run check:client-boundary` must stay green. CSP header changes in prod builds —
intended, and the plan's only user-visible change.
**Acceptance:** drift tests green; dev `curl -sI localhost:3000 | grep -i
content-security-policy` shows vimeo in frame-src; a vimeo iframe in a test page survives the
sanitizer.
**Rollback:** revert the commit; next.config.ts and sanitize-html.ts regain their literal lists.

## Task 3 — Beacon + visitor role pins (~30 min)

**Verified scope** (audit's class-name grep overstated the gap):
`SyncEndpointAuthorizationTest` already pins staff-403 on `rss-feeds/sync` AND
`sipp-schedules/sync` + staff-can-view; `AdminVisitorApiTest` covers every admin visitor
endpoint incl. unauthenticated 401; `PublicApiTest:226` pins the beacon's `throttle:10,1`.
Two real gaps:

1. **Unsigned beacon rejection** — every existing beacon test uses the `signedPostJson` helper;
   nothing pins fail-closed for an unsigned POST. Add to `PublicApiTest`:
   `$this->postJson('/api/v1/public/visitors', ['path' => '/'])->assertUnauthorized();`
   (phpunit.xml forces `API_SHARED_SECRET=testapikey`, so the middleware's skip path can't apply.)
2. **Staff can-view visitors** — `AdminVisitorApiTest` exercises only admin_it. Following its
   existing pattern (`User::factory()->create(['role' => 'staff_humas'])` +
   `actingAs($user, 'sanctum')` — same as SyncEndpointAuthorizationTest): staff_humas
   `GET /api/v1/admin/visitors/overview` → 200, pinning the routes/api.php:188-192 intent
   against future role-tightening.

Explicitly skip: Me/Logout (plain `auth:sanctum`), WordPress importer (env-gated + admin_it,
fossil), AuditLog/Dashboard/admin CRUD (covered by `AdminListEndpointsContractTest`).
**Acceptance:** `php artisan test --filter='PublicApiTest|AdminVisitorApiTest'` green, then full
`composer test` before push (deletes `bootstrap/cache/*.php` — not while a dev server is
mid-request). **Rollback:** tests only — revert the commit.

## Task 4 — Commit hygiene

Sequence, each independently revertable (repo conventional style):

1. `chore(deps): bump tiptap, sanitize-html, lucide-react past advisories`
2. `chore(deps-dev): refresh dev resolutions past audit advisories`
3. `fix(frontend): source embed allowlist, sanitizer, and CSP from one host set`
4. `test(backend): pin unsigned beacon rejection and staff visitor reads`
5. `docs(security): add 2026-09-05 audit report and hardening plan` — sweeps the pending docs set
   (6 files from another session + `docs/audit-2026-09-05/` + INDEX.md + this plan). **Operator
   reviews those docs first** — not authored in this arc. Never commit release artifacts.

T1–T2 (frontend) and T3 (backend) are independent — can interleave; T4 last.

## Explicitly out of scope (parked — do not reopen in this plan)

- CSP `img-src https:` wildcard tightening — host inventory for plain `<img>` sources unverified;
  `images.remotePatterns` doesn't constrain unoptimized `<img>`. Needs its own host audit first.
- `cms-transport.ts` split (850 LOC) — shared runtime contract deliberately protected; own plan.
- Updater V2 splits / V1 deletion — ADR-001 sealed; V1 gated on the B1 staging drill (operator).
- phpstan baseline burn-down (349 messages) — CI caps growth; no risk return at level 6.
- ADR-004 nonce CSP — reopen trigger resolved (stored-XSS paths closed); revisit on a new driver.
- WordPress importer removal — rejected twice.
- dependabot.yml grouping — CI-resilience Task 3, operator's call; T1's `bun audit fix` makes it
  less urgent.

## Full verification checklist (before push)

1. `cd frontend && bun run test && bun run typecheck && bun run lint && bun run
   check:client-boundary && bun run build:validation` (bun requires `frontend/` as cwd — Bash cwd
   persists between calls)
2. `cd backend && composer test`
3. `bun audit` — record final counts in the T1 commit body
4. Optional if the docker dev stack is in use: one boot of `docker compose up -d backend` to
   re-prove the sanitize-html `serverExternalPackages` workaround post-bump
5. Pre-push self-review: read `git diff origin/master..HEAD` end-to-end (solo direct-push means
   this pass is the only review the code gets)

## Release notes

Rides the next release cut (VERSION bump = operator's call). Only user-visible change: CSP
frame-src gains `player.vimeo.com` (T2). No backend, route, or wire-contract changes; rollback =
revert + rebuild.
