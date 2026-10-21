---
goal: Isolate CMS authentication from public translation scripts
version: 1.0
date_created: 2026-10-19
last_updated: 2026-10-19
status: Planned
upstream_spec: docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md
target_executor: /tdd-write-code
tags: [security, tdd, vertical-slice]
---

# Implementation Plan: CMS Origin Isolation

## 1. Architectural Strategy and Task Graph

Implement the approved four-origin contract without changing the public API
wire format or adding a database migration. Keep `FRONTEND_URL`, the signed
public-read API, and public media URLs on their public origins. Move only the
stateful CMS browser API and its session cookie into the `admin` subdomain tree.
Enforce the separation at CORS, Laravel host/origin guards, Next host routing,
and host-specific CSP; no single layer is treated as the security boundary.

The public-translation implementation currently exists as uncommitted work in
the sibling `feature/local-image-previews` worktree. **P0 blocks implementation
until that work is finalized and integrated into the shared base.** By explicit
user direction, only Tickets 001–003 (backend auth diagnostics and CMS session
isolation) may proceed before P0; all other tickets remain blocked. Do not copy,
merge, or edit that sibling worktree from this plan branch. The host/CSP tickets
depend on its translator runtime and route eligibility contract.

Execute tickets sequentially. The graph shows technical dependencies; it does
not authorize parallel branch execution.

```mermaid
graph TD
    P0[Prerequisite: integrate public translation work] --> T10[Host routing]
    T1[CMS origin alignment contract] --> T2[Operator auth diagnostics]
    T1 --> T3[CMS cookie and CORS isolation]
    T2 --> T3
    T3 --> T4[API host and Origin guard]
    T4 --> T5[SIPP safe HTTP semantics]
    T4 --> T6[RSS and YouTube status reads]
    T1 --> T7[Public preview signing]
    T3 --> T8[Public media and PDF delivery]
    T8 --> T9[Public maintenance health route]
    T3 --> T10
    T4 --> T10
    T8 --> T10
    T10 --> T11[Host-scoped translation CSP]
    T3 --> T12[Explicit release browser bases]
    T8 --> T12
    T11 --> T12
    T12 --> T13[Artifact receipt and packaging]
    T4 --> T14[CMS API URL for office push]
    T12 --> T15[Updater and cPanel cutover contract]
    T14 --> T15
    T15 --> T16[Align session driver configuration]
    T16 --> T17[Document approved cookie/session cutover]
    T7 --> T18[Cross-origin rehearsal and final gate]
    T9 --> T18
    T11 --> T18
    T13 --> T18
    T15 --> T18
    T17 --> T18
```

### Execution preconditions

1. Finalize and integrate the existing public-translation work before starting
   implementation on this branch. Rebase or synchronize this plan branch through
   the repository's integration workflow; do not merge sibling branches here.
2. Confirm the hosting account's supported routing method for TLS and the nested
   `api.admin.pn-tanahgrogot.go.id` alias before the deployment-rehearsal ticket.
3. Keep all production DNS, environment, session-store, and deployment actions
   out of code tickets. They require a separate explicit operator approval.

## 2. Requirements and Constraints

### Requirements

- **REQ-001 — Host separation:** Public frontend/API/media remain on
  `pn-tanahgrogot.go.id` / `api.pn-tanahgrogot.go.id`; CMS frontend/auth API use
  `admin.pn-tanahgrogot.go.id` / `api.admin.pn-tanahgrogot.go.id`. (Design:
  Approved Host Layout)
- **REQ-002 — Auth isolation:** Credentialed CORS and stateful Sanctum browser
  authentication accept only `CMS_FRONTEND_URL`; the new session cookie is
  scoped to `.admin.pn-tanahgrogot.go.id`. (Design: Origin, Cookie, and API
  Contract)
- **REQ-003 — Server-side request boundary:** Stateful admin/auth requests
  require the exact CMS `Origin`; public API hosts reject admin/auth, Sanctum,
  Filament, and updater-operation routes. Stateless personal-token imports remain
  supported on the admin API host. (Design: Origin, Cookie, and API Contract)
- **REQ-004 — Safe HTTP semantics:** Admin GET requests are read-only. SIPP
  `ping` is POST; stale-run reconciliation does not occur during SIPP, RSS, or
  YouTube status GETs. (Design: CSP and Translation Boundary)
- **REQ-005 — Public URL integrity:** Public preview pages and signed preview API
  URLs continue to use public origins even when CMS requests arrive through the
  admin API alias. Public browser media and PDF attachments continue using the
  public media origin and fixed server-side attachment upstream. (Design:
  Origin, Cookie, and API Contract)
- **REQ-006 — Host-specific translation:** GTranslate loads only after opt-in on
  the enumerated public paths. CMS, preview, maintenance, API, and unknown-host
  responses never receive provider script permissions. (Design: CSP and
  Translation Boundary)
- **REQ-007 — Reproducible release:** Admin API, public media, and CMS frontend
  build origins are explicit release inputs; build and packaging fail closed
  when they are missing or inconsistent. (Design: Frontend build/runtime
  environment)
- **REQ-008 — Operator cutover:** SIPP push commands and updater smoke checks use
  their correct origins; cookie/session invalidation is driver-aware and
  operator-approved. (Design: Cutover and Rollback)

### Constraints

- **CON-001 — Quality floor:** Backend and frontend suites, typecheck, linters,
  static analysis, client-boundary, ISR, and secret-scan gates pass per
  `CONSTRAINTS.md`. Add no suppressions, skipped tests, weakened assertions, or
  lowered thresholds.
- **CON-002 — Existing API contracts:** Preserve the public HMAC-signed read
  contract and the current admin JSON envelopes. No new table or API envelope is
  in scope.
- **CON-003 — Updater scope:** `packages/updater/src/` is sealed. Update only the
  required environment/runbook configuration unless a separately approved ADR
  explicitly expands updater source scope.
- **CON-004 — Production safety:** No DNS, TLS, production `.env`, session-store
  revocation, or deploy operation occurs without its own operator approval.
- **CON-005 — Configuration safety:** Continue reading environment values from
  Laravel `config()` at runtime; production release builds must not derive the
  admin API host from the public API URL.

## 3. Risks and Assumptions

- **RISK-001 — Translation dependency:** The public-translation branch currently
  contains uncommitted work. Until integrated, host-specific CSP behavior cannot
  be verified against the real runtime. Blocks Tickets 10–11 and the final
  browser rehearsal.
- **RISK-002 — Same-site sibling origins:** Public and admin subdomains share a
  registrable domain. Cookie scoping alone is insufficient; exact CORS, server
  `Origin` validation, API host routing, safe GET semantics, and CSRF protections
  must all be tested together.
- **RISK-003 — Session driver mismatch:** `ops/cpanel.env.template` currently
  sets `SESSION_DRIVER=file`, while cPanel preflight, Docker entrypoint, and
  backend examples expect `database`. Confirm the effective production driver
  and operator-preferred source of truth before reconciling these files; revoke
  database rows or stored files according to the effective driver, not an
  assumed value.
- **RISK-004 — cPanel nested hostname:** DNS/TLS provisioning was confirmed as
  possible, but the supported nested-subdomain/vhost mapping still needs a
  rehearsal. Preserve the original Host through the trusted proxy.
- **RISK-005 — CSP intersection:** Next response headers and any Apache/vhost CSP
  can intersect or override policy. Test the effective policy by host and path,
  including rule order and unknown-host behavior.
- **RISK-006 — Preview signature host:** `PreviewUrl` currently falls back to
  `localhost` because `app.frontend_url` is absent. The implementation must pin
  the public frontend and API signature hosts without mutating a shared URL
  generator root.
- **RISK-007 — Provider supply chain:** GTranslate's `latest` script remains an
  unpinned third-party dependency. The accepted design isolates CMS
  authentication but does not remove this public-page supply-chain risk.
- **RISK-008 — Updater verification:** Current smoke examples target the Laravel
  API rather than the Next homepage/static asset. Correct the environment and
  verify the sealed Updater pipeline without refactoring its package source.

No `[ASSUMPTION]` tags are present in the approved design. Unknown hosting and
effective session-driver values are verification gates, not assumed facts.

## 4. Tracer-Bullet Implementation Slices

### Phase 1: Establish the CMS authentication boundary

#### Ticket-001: Separate CMS auth identity from public frontend identity

- **Blocked by:** None.
- **Target Seam:** `AuthOriginConfig::validate()`.
- **Upstream Ref:** Design: Current Risk and Load-bearing Constraints; Origin,
  Cookie, and API Contract; ADR-0010.
- **File Impact:** `backend/app/Support/AuthOriginConfig.php`,
  `backend/config/cors.php`, `backend/app/Providers/AppServiceProvider.php`,
  `backend/tests/Unit/Support/AuthOriginConfigTest.php` (new) — **Size M**.
- [x] **Step 1 (RED):** Add focused tests proving public `FRONTEND_URL` remains
  distinct from `CMS_FRONTEND_URL`, CMS auth validation rejects an unset/malformed
  CMS origin, `SESSION_DOMAIN` covers admin hosts but not public hosts, and
  config-cache-safe access uses `config()` values. Run
  `cd backend && php artisan test --filter=AuthOriginConfigTest` and confirm the
  new expectations fail.
- [x] **Step 2 (GREEN):** Add the CMS origin config accessor and alignment
  validation. Keep `FRONTEND_URL` for public metadata/preview identity; make
  production boot validation fail closed on invalid CMS auth alignment.
- [x] **Step 3 (VERIFY):** Run the focused test, existing auth-related tests,
  `./vendor/bin/pint --test`, and `./vendor/bin/phpstan analyse` on changed PHP
  paths. Confirm no secrets are emitted in diagnostics.
- [x] **Step 4 (COMMIT):** `feat(auth): separate CMS origin validation`

#### Ticket-002: Make auth diagnostics and preflight report the CMS origin

- **Blocked by:** Ticket-001.
- **Target Seam:** `auth:doctor` and `ops/scripts/cpanel-preflight.sh`.
- **Upstream Ref:** Design: Origin, Cookie, and API Contract; ADR-0010.
- **File Impact:** `backend/app/Console/Commands/AuthDoctorCommand.php`,
  `backend/tests/Feature/Console/AuthDoctorCommandTest.php` (new),
  `ops/scripts/cpanel-preflight.sh`,
  `ops/scripts/cpanel-preflight.test.sh` (new) — **Size M**.
- [x] **Step 1 (RED):** Assert `auth:doctor` reports both public and CMS origins
  without secrets, exits non-zero for misaligned CMS settings, and the cPanel
  preflight rejects invalid CMS URL/stateful/cookie-domain combinations. Run
  the focused PHPUnit and shell tests and confirm the expected failures.
- [x] **Step 2 (GREEN):** Update the command and preflight checks to validate
  `CMS_FRONTEND_URL` and the admin-only session domain while retaining public
  `FRONTEND_URL` checks for public URLs.
- [x] **Step 3 (VERIFY):** Run the focused PHPUnit test, shell test, and
  `php artisan auth:doctor` with test-only aligned and misaligned configurations.
- [x] **Step 4 (COMMIT):** `test(auth): verify CMS origin preflight`

#### Ticket-003: Restrict Sanctum cookies and browser auth to the CMS host

- **Blocked by:** Tickets 001–002.
- **Target Seam:** Admin CSRF bootstrap and `frontend/src/proxy.ts` session gate.
- **Upstream Ref:** Design: Origin, Cookie, and API Contract; Legacy cookie
  transition; ADR-0010.
- **File Impact:** `backend/config/session.php`, `backend/config/sanctum.php`,
  `backend/app/Support/AuthOriginConfig.php`, `backend/phpunit.xml`,
  `backend/.env.example`, `backend/tests/Feature/AuthOriginCookieScopeTest.php`
  (new), `backend/tests/Unit/Support/AuthOriginConfigTest.php`,
  `backend/tests/Unit/Config/AuthOriginDefaultConfigTest.php` (new),
  `frontend/src/proxy.ts`, `frontend/src/proxy.test.ts`,
  `frontend/.env.production.example`, `frontend/README.md`,
  `docker/backend/entrypoint.sh`, `docker/backend/.env.docker.example`,
  `docker-compose.yml`, `ops/cpanel.env.template`,
  `ops/ENVIRONMENT.md`, `ops/scripts/cpanel-preflight.sh`,
  `ops/scripts/cpanel-preflight.test.sh` — **Size L**.
- [x] **Step 1 (RED):** Test that the session cookie uses
  `web-cms-admin-session`, its domain is `.admin.pn-tanahgrogot.go.id`, Sanctum
  configuration lists only the admin frontend/API hosts as stateful, and CORS
  allows only the CMS frontend origin with no wildcard patterns. Prove the proxy
  rejects the legacy cookie name and ignores a stale
  `SESSION_COOKIE=web-cms-session` value. On public and CMS HTML
  navigations, assert host-only and parent-domain legacy session/XSRF cookies are
  expired; verify CSRF bootstrap sets `XSRF-TOKEN` for the admin domain, the
  active admin cookie is not expired, RSC/static requests carry no cleanup
  headers, and document redirects expire legacy cookies. Verify cPanel preflight
  rejects the legacy cookie name. Host-based `/cms` routing is owned by
  Ticket-010. Verify the local, Docker, and cPanel env templates define
  `CMS_FRONTEND_URL`. Run focused backend/frontend and shell tests; confirm
  failures.
- [x] **Step 2 (GREEN):** Apply the new cookie name/domain/stateful hosts to
  Laravel configuration, auth validation, cPanel preflight, and checked-in
  environment templates. Include the CMS frontend origin in local, Docker, and
  cPanel templates and generated Docker backend configuration. Make the Next
  proxy reject the legacy name and expire legacy cookies only on HTML navigations,
  preserving static-asset cacheability. Keep local test configuration supported
  without production fallbacks.
- [x] **Step 3 (VERIFY):** Re-run the focused backend/frontend tests, full suites,
  static analysis, lint, and typecheck. Verify CSRF bootstrap and a CMS session
  use the admin API origin in a browser test; assert expired legacy-cookie
  headers and verify the active CMS session is confined to the admin host.

  - Verified on 2026-10-20: full backend/frontend suites, typecheck, Pint,
    Larastan, changed-file ESLint, cPanel preflight test, and local Playwright
    smoke (CSRF 204, login 200, admin dashboard API 200; public host cookie jar
    empty).
  - Resolved on 2026-10-20: the pre-existing layout `import/order` error was
    fixed without changing behavior; full lint and typecheck now pass.
    Full operational cutover documentation is Ticket-017.
- [x] **Step 4 (COMMIT):** `fix(auth): isolate CMS session cookies`

#### Ticket-004: Reject admin API requests on the wrong host or origin

- **Blocked by:** Ticket-003.
- **Target Seam:** Stateful admin route middleware.
- **Upstream Ref:** Design: Origin, Cookie, and API Contract; Host Routing;
  Verification Plan.
- **File Impact:**
  `backend/app/Http/Middleware/RequireCmsOrigin.php` (new),
  `backend/app/Http/Middleware/EnsureApiHost.php` (new),
  `backend/app/Support/AuthOriginConfig.php`,
  `backend/bootstrap/app.php`, `backend/routes/api.php`,
  `backend/routes/web.php`,
  `backend/app/Providers/Filament/AdminPanelProvider.php`,
  `backend/tests/Feature/Middleware/RouteMiddlewareMatrixTest.php`,
  `backend/tests/Feature/Middleware/CmsOriginGuardTest.php` (new),
  `backend/tests/Feature/Updater/V2/CutoverHttpTest.php`,
  `backend/tests/TestCase.php`,
  `backend/tests/Unit/Support/AuthOriginConfigTest.php` — **Size L**.
- [x] **Step 1 (RED):** Add two-way host matrix tests for public and CMS API/web
  routes, including Filament Livewire update; verify trusted-proxy forwarded-host
  spoofing cannot cross the boundary. Prove wrong-host personal-token imports
  create no records or integration runs, while valid admin-host imports work
  without a browser Origin. Pin Sanctum CSRF and Filament routes. Confirm focused
  tests fail.
- [x] **Step 2 (GREEN):** Register path-aware browser-Origin protection in the
  `web` middleware group for auth/admin/CSRF endpoints, and apply host guards to
  explicit public/admin API groups, web cutover routes, Filament Livewire routes,
  and the Filament panel. Require exact `Origin` equality for stateful
  browser-session routes. Use the original `Host`, not `X-Forwarded-Host`, for
  host authorization; the documented reverse proxy preserves the original Host.
- [x] **Step 3 (VERIFY):** Run
  `cd backend && php artisan test --filter='RouteMiddlewareMatrixTest|CmsOriginGuardTest|AuthOriginConfigTest|CutoverHttpTest|SippPushImportTest'`.
  Check route list/middleware order and confirm public signed reads remain
  available on `api.pn`. Also run `composer test`, Pint, Larastan, and the
  cPanel auth-origin preflight.
- [x] **Step 4 (COMMIT):** `feat(auth): enforce CMS API host boundary`

#### Ticket-005: Make SIPP diagnostics use safe HTTP methods

- **Blocked by:** Ticket-004.
- **Target Seam:** SIPP status and ping routes.
- **Upstream Ref:** Design: CSP and Translation Boundary; Verification Plan.
- **File Impact:**
  `backend/app/Http/Controllers/Api/V1/Admin/AdminSippScheduleController.php`,
  `backend/routes/api.php`, `frontend/src/lib/cms-admin/sipp.ts`,
  `frontend/src/lib/cms-admin/sipp.test.ts` (new),
  `backend/tests/Feature/SippPingTest.php`,
  `backend/tests/Feature/Api/V1/Admin/SippScheduleSyncEndpointTest.php`,
  `backend/tests/Feature/IntegrationRunCoordinatorTest.php`,
  `backend/tests/Feature/SippSyncToggleTest.php`,
  `backend/tests/Feature/Middleware/RouteMiddlewareMatrixTest.php`,
  `backend/app/Services/Integrations/SippSyncService.php`,
  `backend/app/Services/Integrations/IntegrationRunCoordinator.php` (comment only),
  `backend/storage/api-specs/openapi.json`, `frontend/openapi.json`,
  `frontend/src/lib/generated/api-schema.ts`,
  `frontend/src/lib/cms-admin-types.ts` (method comment only),
  `docs/ARCHITECTURE.md` (endpoint and regression-test map)
  — **Size L** (one SIPP endpoint lifecycle; approved scope extension).
- [x] **Step 1 (RED):** Assert `ping` is POST, SIPP status GET does not finalize
  stale runs, the admin client sends POST for ping, and the existing sync/start
  path still finalizes stale runs. Replace the current status-GET finalization
  assertion with the read-only contract. Confirm endpoint/client tests fail.
- [x] **Step 2 (GREEN):** Move SIPP `ping` to POST and remove reconciliation
  side effects from the status GET. Reuse the existing coordinator start method
  inside the acquired-lock path so ordinary sync starts still finalize stale
  predecessors. Preserve lock contention handling, metadata, UI calls, and
  response envelopes. Keep dependent route/toggle tests aligned with POST and
  synchronize the documented/generated ping method without altering DTO shapes.
- [x] **Step 3 (VERIFY):** Run the focused backend and frontend checks:

  ```bash
  cd backend && php artisan test --filter='SippPingTest|SippScheduleSyncEndpointTest|IntegrationRunCoordinatorTest'
  cd frontend && npx vitest run src/lib/cms-admin/sipp.test.ts
  cd frontend && npm run typecheck
  ```
- [x] **Step 4 (COMMIT):** `fix(sipp): keep status reads side-effect free`

#### Ticket-006: Keep RSS and YouTube status reads observational

- **Blocked by:** Ticket-004.
- **Target Seam:** `AdminRssController::status()` and
  `AdminYoutubeFeedController::status()`.
- **Upstream Ref:** Design: CSP and Translation Boundary; Verification Plan.
- **File Impact:**
  `backend/app/Http/Controllers/Api/V1/Admin/AdminRssController.php`,
  `backend/app/Http/Controllers/Api/V1/Admin/AdminYoutubeFeedController.php`,
  `backend/tests/Feature/Api/V1/Admin/IntegrationStatusReadOnlyTest.php` (new) —
  **Size S**.
- [x] **Step 1 (RED):** Prove status GETs leave stale integration runs unchanged
  and verify the existing sync-start path still performs required reconciliation.
- [x] **Step 2 (GREEN):** Remove reconciliation side effects from RSS and YouTube
  status handlers; do not weaken sync lifecycle behavior.
- [x] **Step 3 (VERIFY):** Run the new feature test and
  `cd backend && php artisan test --filter='IntegrationSyncTest|IntegrationRunCoordinatorTest'`.
- [x] **Step 4 (COMMIT):** `fix(integrations): keep status reads read-only`

- [x] **VERIFY PHASE 1:** Run focused backend tests for Tickets 001–006 and
  `cd backend && composer test` on an idle test environment. Do not run the
  preflight while a dev server is handling requests; it clears bootstrap cache.
- **Verification record (2026-10-20):** Backend: 1,375 passed, 1 existing
  `CutoverHttpTest` skip, 7,535 assertions. Frontend: 1,172 passed. Full ESLint,
  typecheck, API-type generation check, Pint, Larastan, and cPanel auth-origin
  preflight passed. The inherited skip is not a production-release waiver;
  final release gates remain pending. No SQL/migration changes were needed.
- [x] **APPROVAL PHASE 1:** User approved continuing to Phase 2 on 2026-10-20.

### Phase 2: Preserve public preview, media, and host behavior

#### Ticket-007: Generate previews for the public origins

- **Blocked by:** Ticket-001.
- **Target Seam:** `PreviewUrl::for()`.
- **Upstream Ref:** Design: Current Risk and Load-bearing Constraints; Origin,
  Cookie, and API Contract; Acceptance Criteria.
- **File Impact:** `backend/config/app.php`,
  `backend/app/Support/PreviewUrl.php`,
  `backend/tests/Feature/PreviewApiTest.php`,
  `docs/ARCHITECTURE.md` (preview test-seam map) — **Size S**.
- [x] **Step 1 (RED):** Add a regression test that creates a preview while the
  request host is `api.admin`, asserts the preview page uses public
  `FRONTEND_URL`, and proves its signed API URL validates on `api.pn` but not on
  `api.admin`.
- [x] **Step 2 (GREEN):** Map `app.frontend_url` from `FRONTEND_URL`; generate
  the signed API URL against public `APP_URL` using an isolated URL-generation
  seam. Never leave a mutated shared URL generator root behind.
- [x] **Step 3 (VERIFY):** Run
  `cd backend && php artisan test --filter=PreviewApiTest` and public preview
  contract tests.
  - Verified: posts/pages signatures bind to the public API, not the CMS API;
    warmed shared-generator state remains unchanged. Draft PDF fixtures request
    the public API origin. Full backend: 1,385 passed, 1 inherited skip; Pint and
    Larastan passed. HTTPS request-scheme preservation remains a Ticket-015
    environment rehearsal requirement.
- [x] **Step 4 (COMMIT):** `fix(preview): pin signed URLs to public API`

#### Ticket-008: Keep public media and PDF delivery on the public API

- **Blocked by:** Ticket-003.
- **Target Seam:** `resolveBrowserMediaUrl()` and `attachmentProxyUrl()`.
- **Upstream Ref:** Design: Origin, Cookie, and API Contract; CSP and Translation
  Boundary; Verification Plan.
- **File Impact:** `frontend/src/lib/api-config.ts`,
  `frontend/src/lib/api-config.test.ts`, `frontend/src/lib/attachment.ts`,
  `frontend/src/lib/attachment.test.ts`,
  `frontend/src/app/api/attachment/[...path]/route.test.ts`,
  `frontend/.env.example` (public media and local host contract) — **Size M**.
- [x] **Step 1 (RED):** Add tests proving public storage paths resolve through
  `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL`, CMS admin API calls still use
  `NEXT_PUBLIC_BACKEND_API_BASE_URL`, and `attachmentProxyUrl()` accepts the
  explicit public media origin but rejects unrelated origins. Pin the proxy's
  server-side upstream to `BACKEND_API_BASE_URL`.
- [x] **Step 2 (GREEN):** Split the browser media resolver from the admin API
  resolver and extend the same-origin PDF proxy's approved source-origin check.
  Do not accept a browser-supplied upstream URL.
- [x] **Step 3 (VERIFY):** Run the focused frontend suites:

  ```bash
  cd frontend && npx vitest run \
    src/lib/api-config.test.ts \
    src/lib/attachment.test.ts \
    'src/app/api/attachment/[...path]/route.test.ts'
  ```
- [x] **Step 4 (COMMIT):** `fix(media): keep public assets on public API`

#### Ticket-009: Keep maintenance retry on the public origin

- **Blocked by:** Ticket-008.
- **Target Seam:** Maintenance retry health request.
- **Upstream Ref:** Design: Frontend build/runtime environment; CSP and Translation
  Boundary; Verification Plan.
- **File Impact:** `frontend/src/app/maintenance/page.tsx`,
  `frontend/src/app/api/public/health/route.ts` (new),
  `frontend/src/app/api/public/health/route.test.ts` (new),
  `frontend/src/app/api/health/route.ts` (shared same-origin alias, new),
  `frontend/src/app/api/health/route.test.ts` (new),
  `frontend/src/app/maintenance/page.test.tsx` (new) — **Size M**.
- [x] **Step 1 (RED):** Assert the public browser retries only a same-origin health
  handler and that the handler checks the public API server-side; no browser
  request targets `api.admin`.
- [x] **Step 2 (GREEN):** Route maintenance retry through the allowlisted
  same-origin `/api/health` alias on both frontend hosts, reusing the public
  handler's fixed upstream and no-store response. Keep `/api/public/*`
  public-host-only. Retain timeout and fail-open behavior; unusable JSON must
  never report a healthy API. This alias scope extension was user-approved.
- [x] **Step 3 (VERIFY):** Run the new route/page tests and
  `cd frontend && npm run typecheck`.
- [x] **Step 4 (COMMIT):** `fix(maintenance): probe public health same-origin`

#### Ticket-010: Route each frontend host to its intended application surface

- **Blocked by:** Tickets 003, 004, and 008.
- **Target Seam:** `proxy()` host/path routing.
- **Upstream Ref:** Design: Host Routing; Verification Plan; approved host layout.
- **File Impact:** `frontend/src/proxy.ts`, `frontend/src/proxy.test.ts`,
  `frontend/src/lib/host-policy.ts` (shared routing/header helper, new),
  `frontend/src/lib/host-policy.test.ts` (new),
  `frontend/src/lib/api-config.ts`, `frontend/src/lib/api-config.test.ts`
  (exact CMS-origin validation),
  `frontend/src/lib/csp-headers.ts` (restrictive denial policy) — **Size L**
  (one shared host/trust-policy seam; approved integration scope).
- [x] **Step 1 (RED):** Test public `/cms` redirects preserve path/query to the
  admin host; admin `/` redirects to `/cms/login`; `/cms/*`, `/_next/*`,
  `/assets/*`, `/pdf.worker.min.js`, `/maintenance`, `/api/attachment/*`, and
  public-only `/api/public/*` survive on the correct hosts; unknown/missing
  hosts receive a restrictive 404; CMS host does not serve public content
  routes. Verify `www` redirects to the apex or is handled as an explicit public
  alias.
- [x] **Step 2 (GREEN):** Add exact host routing using configured origins. Keep
  host checks independent of untrusted forwarded-host values and preserve full
  document navigation across origins. Validate raw Host authority syntax and
  ports. Shared-host mode is restricted to non-production loopback development;
  colliding nonlocal/production host identities fail closed in routing and
  header rules. CMS redirects use temporary 307 and private/no-store headers so
  rollback remains reversible; stable `www` canonicalization uses 308.
  Authoritative maintenance rewrites use the configured host origin rather than
  Node's internal request URL, and explicitly remove translation permissions
  from the maintenance response. Frontend self-origin DNS/TLS reachability is
  included in the later host rehearsal.
- [x] **Step 3 (VERIFY):** Run `cd frontend && npx vitest run src/proxy.test.ts`
  and browser-check apex, `www`, admin, nested API, and unknown-host behavior.
  Confirm `www` is canonicalized before Next, or receives the same public CSP
  and translation allowlist if it remains served. Check a valid port-bearing
  Host and an authoritative maintenance rewrite on each configured host; verify
  the maintenance document has no translation-provider permission.
- [x] **Step 4 (COMMIT):** `feat(security): isolate CMS routing and CSP`
  (combined with Ticket-011 so routing and trust grants remain atomic).

#### Ticket-011: Scope translation CSP to eligible public routes

- **Blocked by:** Ticket-010 and prerequisite P0 (translation runtime integrated).
- **Target Seam:** Shared translator route eligibility and
  `contentSecurityPolicy()` host/path rules.
- **Upstream Ref:** Design: CSP and Translation Boundary; ADR-0010; public
  translation prerequisite.
- **File Impact:** `frontend/src/lib/gtranslate.ts`,
  `frontend/src/lib/csp-headers.ts`, `frontend/next.config.ts`,
  `frontend/src/lib/gtranslate.test.ts`,
  `frontend/src/lib/csp-headers.test.ts`, `frontend/next.config.test.ts` —
  **Size L** (single coupled trust-policy seam).
- [x] **Step 1 (RED):** Pin the public route allowlist and explicit denylist;
  eligible paths are `/`, `/aplikasi`, `/artikel`, `/berita`, `/galeri`,
  `/halaman`, `/hubungi-kami`, `/jadwal-sidang`, `/kebijakan-privasi`,
  `/kegiatan`, `/lelang`, `/liputan`, `/maklumat-pelayanan`, `/pencarian`,
  `/pengumuman`, `/prestasi`, `/relaas`, `/statistik-perkara`, `/status`,
  `/survei`, and `/ucapan` (prefixes include nested paths). Deny `/preview`,
  `/cms`, `/api`, `/maintenance`, and `/_next`. Assert provider sources never
  appear on denied/unknown hosts. Also pin exact directive tokens, strict base
  policy, CSP rule precedence, and CMS API exclusion from public `connect-src`.
- [x] **Step 2 (GREEN):** Derive translator runtime eligibility and
  `translationCspSourcePatterns()` from the same allowlist. Add only exact
  provider origins on eligible public host/path rules. Keep public
  `connect-src` free of `api.admin`; CMS `connect-src` allows only its admin API.
  Public `media-src` allows `api.pn` for direct video; public PDF iframes use
  `api.pn` in `frame-src`, while pdf.js continues through the same-origin proxy.
  CMS preview `media-src`/`frame-src` allow only the public media and admin API
  origins required by their previews. Preserve existing fonts/embeds and do not
  add `unsafe-eval`, wildcards, or provider image permissions.
- [x] **Step 3 (VERIFY):** Run
  `cd frontend && npx vitest run src/lib/gtranslate.test.ts src/lib/csp-headers.test.ts next.config.test.ts`,
  then inspect effective headers for root, public nested routes, CMS, preview,
  maintenance, and unknown hosts. Check for upstream Apache CSP intersection.
- [x] **Step 4 (COMMIT):** `feat(security): isolate CMS routing and CSP`
  (shared host-policy/CSP boundary with Ticket-010).

- [x] **VERIFY PHASE 2:** Run focused backend preview tests and frontend media,
  proxy, health, translator, and CSP suites; run frontend typecheck and lint.
- **Verification record (2026-10-20):** Backend: 1,385 passed, 1 inherited
  `CutoverHttpTest` skip, 7,577 assertions; Pint and Larastan passed. Frontend:
  1,285 passed across 131 files; full typecheck, ESLint, API-type check,
  validation build, client-boundary, and ISR checks passed. Secret scan passed
  against the local fixture values, not production credentials.
  - Local standalone HTTP checks covered public/CMS/unknown/`www` hosts, valid
    port-bearing Host values, public-only API denial, temporary/no-store CMS
    redirects, authoritative maintenance without provider permissions, signed
    Laravel public reads, and the Laravel auth-host boundary.
  - A real local browser verified public-to-CMS document navigation with query
    preservation, login rendering, and maintenance retry recovery on both
    frontend origins. Production DNS/TLS, live CSP intersection, and real
    third-party translation/media rehearsal remain later release gates.
  - The checked-in Apache example has its own restrictive CSP; align upstream
    policy before cutover, rather than assuming Next headers override it.
- [x] **APPROVAL PHASE 2:** User approved continuing to Phase 3 on 2026-10-20.

### Phase 3: Make release and operator configuration preserve the split

#### Ticket-012: Require explicit browser origin build inputs

- **Blocked by:** Tickets 003, 008, and 011.
- **Target Seam:** `check-browser-base.mjs` production build validation.
- **Upstream Ref:** Design: Frontend build/runtime environment; CON-005.
- **File Impact:** `.github/workflows/release.yml`,
  `frontend/scripts/check-browser-base.mjs`,
  `frontend/scripts/check-browser-base.test.mjs` (new),
  `frontend/scripts/release-origins.mjs` (new shared validator),
  `frontend/.env.production.example` — **Size M**.
- **Approved scope clarification (2026-10-20):** User approved pinning public
  `FRONTEND_URL` in addition to the CMS/admin/media inputs, to prevent build-time
  CSP/runtime host drift. No production configuration changes were authorized.
- [x] **Step 1 (RED):** Add tests/build checks rejecting a missing, malformed,
  loopback, public-as-admin, or mismatched `CMS_FRONTEND_URL`, admin API base,
  and public media base. Confirm the existing public-API fallback fails the
  new expectation.
- [x] **Step 2 (GREEN):** Require the existing
  `NEXT_PUBLIC_BACKEND_API_BASE_URL` variable to explicitly target `api.admin`,
  add `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL`, require `CMS_FRONTEND_URL` at build
  time, and remove derivation of the admin base from `PRODUCTION_API_URL`.
- [x] **Step 3 (VERIFY):** Run the new Node test, release workflow validation,
  and `cd frontend && npm run build:cpanel` with isolated non-production test
  origins.
- [x] **Step 4 (COMMIT):** `build(release): require split origin inputs`

#### Ticket-013: Bind browser artifact receipts to every public base

- **Blocked by:** Ticket-012.
- **Target Seam:** `check-browser-artifact.mjs` receipt and cPanel package check.
- **Upstream Ref:** Design: Frontend build/runtime environment; Verification Plan.
- **File Impact:** `frontend/scripts/check-browser-artifact.mjs`,
  `frontend/scripts/check-browser-artifact.test.mjs`,
  `ops/scripts/cpanel-package.sh`, `ops/scripts/cpanel-package.test.sh`,
  `ops/scripts/cpanel-split-packages.py`,
  `ops/scripts/cpanel-browser-base.test.mjs` — **Size L** (one artifact contract).
- **Approved packaging safety clarification (2026-10-20):** User approved
  excluding persisted file sessions and compiled views from staging archives,
  while retaining empty runtime directories. This does not revoke live sessions.
- [x] **Step 1 (RED):** Prove an artifact receipt pins the admin API base, public
  media base, and CMS frontend origin; stale or cross-target receipts and
  packaging without explicit values fail.
- [x] **Step 2 (GREEN):** Extend the receipt and package validation to record and
  compare all public browser bases without putting server secrets in the receipt.
- [x] **Step 3 (VERIFY):** Run
  `cd frontend && npx vitest run scripts/check-browser-base.test.mjs scripts/check-browser-artifact.test.mjs`
  and `node --test ops/scripts/cpanel-browser-base.test.mjs` from the root.
  Run `bash ops/scripts/cpanel-package.test.sh <archive>` only against a selected
  real release archive with expected origins explicitly supplied; never create
  a production distribution just to satisfy this implementation gate.
- [x] **Step 4 (COMMIT):** `build(release): pin split origins in receipt`

#### Ticket-014: Generate office push commands for the CMS API host

- **Blocked by:** Tickets 004 and 012.
- **Target Seam:** Generated SIPP/case-statistics push command.
- **Upstream Ref:** Design: Backend environment; Host Routing; ADR-0010.
- **File Impact:** `backend/config/services.php`,
  `backend/app/Http/Controllers/Api/V1/Admin/AdminSippScheduleController.php`,
  `backend/app/Console/Commands/IssueSippPushToken.php`,
  `backend/app/Console/Commands/PushSippToProduction.php`,
  `backend/tests/Feature/SippPushTokenTest.php`,
   `backend/tests/Feature/SippPushCommandTest.php`, `ops/SIPP-PUSH.md`,
   `backend/app/Support/AuthOriginConfig.php`, `backend/phpunit.xml`,
   `backend/tests/Unit/Support/AuthOriginConfigTest.php` —
   **Size L** (single runner contract with config/target fixtures).
- [x] **Step 1 (RED):** Assert generated instructions and runner defaults target
  `CMS_API_URL` / `api.admin`, never public `APP_URL`; prove stateless personal
  token imports still work on the admin host without a browser Origin.
- [x] **Step 2 (GREEN):** Add `CMS_API_URL` config and update generated commands,
  command examples, and tests. Do not change token scope or output secrecy.
- [x] **Step 3 (VERIFY):** Run
  `cd backend && php artisan test --filter='SippPushTokenTest|SippPushCommandTest|SippPushImportTest'`.
- [x] **Step 4 (COMMIT):** `fix(sipp): target isolated CMS API`

#### Ticket-015: Rehearse the cPanel and Updater host contract

- **Blocked by:** Tickets 012–014.
- **Target Seam:** cPanel environment/preflight and Updater V2 smoke inputs.
- **Upstream Ref:** Design: Approved Host Layout; Cutover and Rollback; ADR-0010.
- **File Impact:** `backend/config/updater.php`, `ops/cpanel.env.template`,
  `ops/ENVIRONMENT.md`, `ops/CPANEL_DEPLOYMENT.md`, `ops/DEPLOYMENT.md`,
  `ops/scripts/cpanel-preflight.sh`,
  `ops/scripts/cpanel-preflight.test.sh`,
  `backend/tests/Feature/Updater/V2/ProductionRuntimeProofTest.php` — **Size L**.
- [x] **Step 1 (RED):** Add/update preflight assertions proving the nested admin
  TLS/host mapping, public Next smoke base, real homepage marker, and real static
  asset path are required. Verify current API-host smoke examples fail the new
  contract.
- [x] **Step 2 (GREEN):** Keep the Next app root/process shared with the sealed
  Updater; move only the CMS/admin operations to `api.admin`. Keep
  `UPDATER_SMOKE_BASE_URL` on the public Next host and use
  `/assets/pn-tanah-grogot-logo.png` as the static-asset probe. Reconcile the
  host/API environment examples without changing updater package source.
- [ ] **Step 3 (VERIFY):** Run focused preflight/shell checks and
  `cd backend && php artisan test --filter=ProductionRuntimeProofTest`. Rehearse
   DNS/TLS aliases in a non-production environment and check preserved Host and
   effective HTTPS request scheme. Signed preview/PDF validation must see the
   same scheme and public host as `APP_URL`; do not rely on forwarded headers
   that Laravel does not trust.
- [x] **Step 4 (COMMIT):** `d48c2149` (runtime/preflight) and `509a6f92`
  (cutover documentation). Step 3 hosting rehearsal remains outstanding.

#### Ticket-016: Align the effective session-driver configuration

- **Blocked by:** Ticket-015 and operator confirmation of the effective
  production `SESSION_DRIVER` and desired cPanel source of truth.
- **Operator confirmation (2026-10-20):** Effective production driver is `file`;
  `backend/.env` is the configuration source of truth. This confirmation covers
  template/preflight alignment only, not production edits or session revocation.
- **Target Seam:** cPanel preflight/session environment contract.
- **Upstream Ref:** Design: Origin, Cookie, and API Contract; RISK-003.
- **File Impact:** `ops/cpanel.env.template`,
  `ops/scripts/cpanel-preflight.sh`, `backend/.env.example`,
  `docker/backend/entrypoint.sh`,
  `ops/scripts/session-driver-contract.test.sh` (new) — **Size M**.
- [x] **Step 1 (RED):** Add a contract test proving the cPanel template,
  preflight, Docker entrypoint, and backend example agree on the confirmed
  driver. Confirm the current `file` versus `database` mismatch fails.
- [x] **Step 2 (GREEN):** After the operator confirms the effective production
  driver, reconcile executable templates and preflight to that choice. Do not
  select a production driver by assumption or clear any production store here.
- [x] **Step 3 (VERIFY):** Run the new contract test, cPanel preflight tests, and
  `bash -n` on modified shell scripts. Verify the effective driver is reported
  consistently.
- [x] **Step 4 (COMMIT):** `d48c2149` — align the operator-confirmed session
  driver independently of cache/queue/nonce and public frontend smoke inputs.

#### Ticket-017: Document approved cookie and session cutover

- **Blocked by:** Tickets 003, 015, and 016.
- **Target Seam:** Operator cutover and rollback runbook.
- **Upstream Ref:** Design: Legacy cookie transition; Cutover and Rollback;
  Acceptance Criteria.
- **File Impact:** `ops/ENVIRONMENT.md`, `ops/CPANEL_DEPLOYMENT.md`,
  `ops/DEPLOYMENT.md`, `ops/scripts/session-cutover-docs.test.sh` (new) — **Size M**.
- [x] **Step 1 (RED):** Add a documentation contract test requiring explicit
  operator approval, effective-driver discovery, driver-specific session
  revocation, expiration of both legacy cookie names on public/CMS hosts, forced
  CMS re-login, and enabling translation only after browser verification.
  Confirm the runbooks fail the contract.
- [x] **Step 2 (GREEN):** Document the production cutover as a separate
  operator-approved step. For `database`, revoke database session rows; for
  `file`, remove files only from the configured session path. Do not execute
  either operation in implementation tickets.
- [x] **Step 3 (VERIFY):** Run the documentation contract test and review each
  runbook's rollback path against the approved design.
- [x] **Step 4 (COMMIT):** `509a6f92` — document the separately approved
  cookie/session cutover and reject active legacy/public session examples.

- [x] **VERIFY PHASE 3 (local contracts only):** Run release-base, receipt/package, SIPP runner,
  Updater smoke, session-driver, and cookie-cutover contract tests. Confirm
  production values are not required or emitted by tests.
- [ ] **APPROVAL PHASE 3:** Stop for user confirmation before final verification.

#### Phase 3 local implementation evidence (2026-10-20)

- Release-origin CLI tests first failed 19/22 cases. Version-2 receipt and
  packaging regressions then reproduced wrong-target acceptance, CLI symlink
  bypass, missing split-ZIP receipts, traced dotenv inclusion, and persisted
  session leakage. Each was corrected before the focused suites passed.
- Receipt/package guards require independently selected caller values. Four
  non-secret origins, actual compiled API/media resolvers, host headers, build
  identity, and static inventory are verified; artifact JavaScript is not run.
- The full packaging suite passed 12/12, including empty runtime directories
  and exclusion of session files, compiled views, app cache, and dotenv variants.
  These tests create temporary synthetic archives, not distribution packages.
- SIPP target tests first failed 12/28 cases. Target validation now precedes
  token creation and default-runner sync; existing tokens and explicit target
  overrides are preserved. Tester review identified a vacuous default-target
  test; it now observes the resolved endpoint on a controlled pre-DNS transport
  failure. Unit tests also cover local loopback support and production rejection.
- Full frontend suite: 1,319 passed; lint, typecheck, and client-boundary passed.
- Full backend suite: 1,400 passed, 1 inherited skip, 7,642 assertions. Full Pint
  and Larastan passed. The inherited updater production-cache/CSRF skip remains
  unresolved and is not waived by this implementation checkpoint.
- Local commits: `033ba164` (release guards/packaging), `1bd39cb3` (SIPP target),
  `d48c2149` (runtime configuration and executable preflight contracts),
  `860361c8` (trailing-dot localhost regression), `509a6f92` (cutover docs).
- A real isolated `npm run build:cpanel` completed against a local signed-read
  Laravel/SQLite fixture, without validation-prerender bypass. It built 61 pages;
  the receipt checked 19 admin and 19 media resolvers. ISR and secret scans
  passed. The build lives outside the repository and is not distributable.
- cPanel preflight, session-driver contract, cutover documentation contract,
  modified shell syntax, Python syntax, and whitespace checks passed. The
  confirmed file-session setting is independent of supported app-cache stores,
  database queue, and database nonce rate limits. No live store was touched.
- The independent documentation agent hit its usage limit; no service upgrade
  was performed. Inline audit found and corrected remaining active legacy-cookie,
  public session-domain, stateful-domain, and non-receipted build examples. The
  documentation regression failed before correction and now passes. Code-fence
  balance, duplicate env assignments, PHP-example syntax (lint only, never run),
  and whitespace checks passed. No standalone markdownlint binary was available;
  these structural checks are not claimed as a full markdownlint run.
- Independent reviewer found an IPv6 unspecified-address gap (`[::]`); a direct
  regression reproduced it, and the shared validator now rejects that form too.
  Self-review also reproduced and rejected trailing-dot `*.localhost.` aliases.
- GitHub Dependabot alert #158 remains open/high (`braces`, GHSA-vfj7-8cjw-p6xm).
  Full npm audit reports 8 high findings in tooling; production-only npm audit
  reports zero. No force-fix or dependency upgrade was performed. Composer audit
  reported no advisories from cache, but Packagist timed out: current online
  backend advisory status is not established.
- Migration/schema trees are unchanged from `31eba1a5` (version 1.21.7). No SQL
  delta, version bump, tag, push, distribution ZIP, publication, or deployment
  was performed.
- **Not performed:** real-host DNS/TLS aliases, effective upstream CSP/HTTPS/Host
  rehearsal, operator-approved session revocation, or a real release-archive
  verification against production targets. Ticket-015 hosting rehearsal and
  Phase-4 release/hosting/security gates remain open. Stop before Ticket-018
  until the user approves the next phase; production actions still need their
  own separate approvals.

### Phase 4: Cross-origin rehearsal and release gate

#### Phase 4 progress (2026-10-21)

- Approved scoped repairs completed and committed locally:
  `a97641bd` scopes cookie-domain validation to hostnames (a non-default port
  previously rejected valid configs and skipped the public-host cookie guard;
  exact-origin/port CORS and Sanctum contracts are unchanged) and `4695a9b4`
  replaces the inherited updater skip with invalid-CSRF `419`, console
  prohibition, HTTP+database `200`, and non-database `422` controls.
- Full backend suite: **1,402 passed, 0 skipped, 7,653 assertions**; Pint and
  Larastan pass. Full frontend suite: **1,319 passed**; lint, typecheck, and
  client-boundary pass. Packaging regression suite: **12/12**.
- Isolated real `build:cpanel` against a local HTTPS Laravel/SQLite fixture:
  61 pages, receipt recorded (19 admin + 19 media resolvers), ISR manifest and
  secret scan pass. The fixture runs production-mode bootstrap and real signed
  reads; it is not a distributable artifact.
- Browser matrix on the fixture (`*.pn-tanahgrogot.go.id` mapped to loopback in
  the test browser only, external origins blocked): public homepage/CSP,
  legacy parent+host cookie expiry, article render, public media source and
  bytes, shared `/api/health` on both hosts, CMS-only `/api/public/*` denial,
  307 private-no-store CMS redirect with query preservation, CMS CSP exact API
  port with no translator/eval, and unknown-host `404` (HTTP-level check).
- Browser auth matrix: real Sanctum login, admin cookie `Secure`/`HttpOnly`
  scoped to `.admin.pn-tanahgrogot.go.id` and invisible to public hosts,
  authenticated API read from exact CMS Origin (`200`), public-Origin and
  missing-Origin rejection (`403`), public auth surface `404`, real POST without
  CSRF `419`, no CMS cookie on 31 observed public requests, and forced re-login
  after cookie removal.
- Signed preview renders draft content (browser `200`); a private PDF streams
  inline as `application/pdf` with `private, no-store` and `nosniff` under a
  valid preview proof, and the same proof cannot read a different path (`404`).
- Security advisory: GitHub #158 (`braces` GHSA-vfj7-8cjw-p6xm) is open/high with
  **no patched release upstream**. Independent review confirms it is
  dev/transitive only (`eslint-config-next`, `shadcn`), absent from the traced
  standalone artifact, and not reachable at runtime. The alert stays open; no
  suppression or forced dependency change was made.
- GitHub default-branch alert triage found a runtime advisory: #164
  `sanitize-html` 2.17.7 (`GHSA-374f-7chj-9948`, low, SMIL namespace-prefix
  bypass allowing `javascript:` URI injection). The operator approved a patch
  release; `sanitize-html` is now 2.18.1 with its transitive `launder` 1.7.2.
  #165/#167/#168 `vite` 8.3.0 (medium/high) are dev-only, Windows-specific
  issues in `launch-editor` argument escaping; with operator approval the
  `vite` toolchain moved to 8.3.4 and `hono` to 4.13.13 (19 dev-only packages,
  zero runtime changes), closing #165–#168. Only #158 (`braces`) remains open
  pending an upstream release.
- Observations recorded honestly: the public article route answers missing or
  draft slugs with a `200` fallback shell containing no draft content
  (pre-existing soft-404 behaviour, not an isolation leak); Composer's online
  advisory check timed out against Packagist, so current online PHP advisories
  are unconfirmed; the multi-check browser preview suite is flaky when a stale
  fixture backend holds the port, while direct and minimal browser checks pass.
- **Still open:** real hosting DNS/TLS alias rehearsal (runbook prepared:
  `ops/HOSTING-REHEARSAL.md`), effective Apache/CDN CSP

#### Hosting rehearsal progress — real edge (2026-10-21)

- Operator deployed backend 1.22.0 live at `api.pn-tanahgrogot.go.id` and set
  `API_BUILD_SHARED_SECRET`; production bootstrap validation passes on first
  web request (auth-origin `.env` block accepted). Public-only npm audit: 0;
  Composer online audit: clean. Only #158 `braces` (dev-only, no upstream
  patch) remains open.
- Production `build-v1` credential accepted; a release build prerendered
  **real production content** (61 pages) — the shipped artifacts above were
  re-packaged from this run.
- Frontend 1.22.0 is staged on the real edge at `test.pn-tanahgrogot.go.id`
  (public-host family). Browser matrix on real DNS/TLS: **9/10 pass** —
  homepage+CSP, CSP never trusts CMS API and no `unsafe-eval`, legacy
  parent+host cookie expiry on navigation, real production article renders,
  shared health `200`, public-only API `200` on public family, CMS path
  `307 private, no-store → admin.` with query preservation, no CMS cookie on
  public host; real media file `200 image/png` via `/storage`.
- R5 media-sampling step flagged "no storage images" — selection artifact of
  the sampled pages, disproven by the direct media check; attachment proxy
  `403` for non-allowlisted png paths is by design.
- Apex `301` (old frontend on `www` family) and `admin.`/`api.admin.` 404s are
  expected pre-wiring state. Pending: wire `admin.` to the same Node app and
  `api.admin.` to `backend/public` (PHP 8.3), then the CMS auth/cookie matrix
  (login, cookie attributes, Origin enforcement, CSRF 419), signed
  preview/private PDF on the real edge, and the operator-approved session
  revocation at cutover.
- Probe-tooling correction recorded: the build-v1 canonical string includes an
  empty query segment (`path..bodyhash`); an earlier diagnostic probe omitted
  it, which briefly mis-blamed two operator-supplied values. Final conclusions
  were re-derived with the corrected canonical.

#### CMS host wiring verified on the real edge (2026-10-21)

- Operator wired `admin.` to the shared Node app (login page `200`, full CSP
  headers, root `307`) and `api.admin.` to the shared `backend/public`
  (Filament `200`, `/up` `200`).
- Credential-free boundary matrix against `api.admin.`: public-only endpoints
  `404` on the CMS host (`/api/v1/public/*`, public health — host-gated by
  design); `auth/user` without Origin `403`; login POST with **public** Origin
  `403`; login POST with the **exact CMS** Origin passes the Origin gate and is
  then rejected `419` by active CSRF (layer order proven); login POST without
  Origin `403`. No production credentials were used, requested, or logged.
- Remaining human checks: one real dashboard login (cookie attributes
  `Secure`/`HttpOnly`/`Domain=.admin.…`, dashboard `200`, logout), signed
  preview/private PDF spot-check, then the separately approved cutover steps
  (public frontend cutover, session revocation, legacy-cookie cleanup).
  intersection, production translation opt-in verification, operator-approved
  session revocation, a security recheck with working advisory feeds, and every
  production action (environment, deploy, release publication, distribution ZIP).

#### Ticket-018: Verify the complete host and trust matrix

- **Blocked by:** Tickets 001–017 and prerequisite P0.
- **Target Seam:** Browser-visible behavior across public, CMS, and API hosts.
- **Upstream Ref:** Design: Verification Plan; Acceptance Criteria; CON-001–004.
- **File Impact:** Existing focused tests from previous tickets plus a browser
  rehearsal record in the plan execution log — **Size M**.
- [ ] **Step 1 (RED):** Before release, run the host/path matrix and record any
  failing public image, PDF, preview, CMS login/CSRF, status GET, redirect, or CSP
  assertion. Do not enable production translation to make a test pass.
- [ ] **Step 2 (GREEN):** Resolve failures only within approved scope; no
  production DNS, session-store clearing, or deployment action occurs here.
- [ ] **Step 3 (VERIFY):** Run `cd backend && composer test`,
  `cd frontend && npm run test`, `npm run typecheck`, `npm run lint`,
  `npm run check:client-boundary`, `npm run check:isr-manifest`,
  `npm run scan:secrets`, and applicable release build/receipt checks. Complete
  the browser matrix: public opt-in translation, public hard navigation,
  `/cms` redirect, admin login/CSRF, public-origin admin rejection, signed
  previews, PDF/video/media loads, maintenance retry, legacy-cookie expiration,
  driver-aware session revocation rehearsal, forced CMS re-login, and unknown-host
  deny. Keep production revocation/deployment gated on separate operator approval.
  Do not run `composer test` while a dev server is mid-request; its preflight
  removes `bootstrap/cache/*.php`.
- [ ] **Step 4 (COMMIT):** No production cutover commit is created by this gate.
  Commit any approved test/code fix in its owning ticket before repeating the
  gate. Production cutover remains a separate operator-approved action.

- [ ] **VERIFY PHASE 4:** All focused and full suites pass; no skipped tests,
  suppressions, or weakened assertions; browser and host checks match the
  acceptance criteria.
- [ ] **APPROVAL PHASE 4:** Stop and obtain explicit operator approval before
  DNS/TLS, production environment, session revocation, or deployment work.

## 5. Rollback and Recovery Plan

- **RBCK-001 — Application rollback:** Redeploy the prior frontend artifact and
  restore the prior auth/CORS/session/API/media environment as a coordinated
  release. The old and new browser API bases are build-time contracts; do not
  roll back only one side.
- **RBCK-002 — Session recovery:** Session-name/domain changes require users to
  sign in again. In a separately approved operation, revoke sessions according
  to the effective `SESSION_DRIVER`: clear the database session rows or remove
  session files from the configured storage path. Expire legacy parent-domain
  session and XSRF cookies; never relabel a legacy session ID as the new cookie.
- **RBCK-003 — Host routing:** Keep existing public host paths available until
  the admin/API aliases pass rehearsal. If the new host is unhealthy, disable
  the new redirects and restore the previous frontend artifact and proxy config;
  do not broaden CORS or cookie scope as an emergency workaround.
- **RBCK-004 — Updater:** Do not edit or split `packages/updater/src/` as part of
  rollback. Restore only verified environment inputs and the prior frontend
  artifact; use the existing Updater V2 recovery runbook for updater failures.
- **RBCK-005 — Provider:** If GTranslate fails verification, remove its public
  CSP/script permission and leave CMS host isolation intact. Do not restore
  same-origin provider execution while admin sessions are available.

## 6. Final Floor-Guard Gate

- [ ] All backend unit, feature, contract, and middleware tests pass.
- [ ] All frontend Vitest suites, typecheck, lint, client-boundary, ISR, and
  release artifact checks pass.
- [ ] Pint and Larastan pass; no PHP, TypeScript, or ESLint suppressions added.
- [ ] Coverage remains at or above `CONSTRAINTS.md` targets: backend 85% lines;
  frontend 80% lines and 75% branches (never below the CI floors).
- [ ] No test was skipped and no existing assertion was removed or weakened.
- [ ] Public translation origins are absent from CMS/preview/unknown-host CSP.
- [ ] Public `FRONTEND_URL`, signed preview API origin, public media origin, and
  CMS API origin are independently tested.
- [ ] Legacy parent-domain session/XSRF cookies expire on public and CMS HTML
  document navigations; cutover docs require driver-aware revocation and explicit
  approval. RSC/static requests do not receive cookie-cleanup headers.
- [ ] cPanel smoke checks target the public Next homepage/static asset; Filament
  and CMS auth operations target `api.admin`.
- [ ] Production cutover has separate explicit operator approval.
