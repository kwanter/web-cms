# Frontend Boundaries Audit

**Consulted lessons before acting:** `<AUDIT_ROOT>/.agent/tools/recall.py ...` exited 127 — recorded BLOCKED/UNVERIFIED.

## Overall assessment: Correct with Medium findings

The Frontend delta refactors the signed-transport/extraction pipeline — extracting an explicit api-config contract, adding server-only guards, a same-origin browser-client pattern, maintenance-probe fail-open behavior, ISR/dynamic classification, and a Next 16 proxy with configurable cookie gate. No confirmed Critical or High findings are attributable to the owned frontend paths. Import isolation is confirmed by three layers (source boundary tests, post-build static chunk scan, synthetic-secret scan), all passing in the observed baseline. The 23-file/188-test Vitest suite, TypeScript, ESLint, validation build, and three post-build guards all pass.

## Request / data-flow map

| Layer | Component | File:Line | Role |
|---|---|---|---|
| Edge | Next 16 middleware proxy | `frontend/src/proxy.ts:1-136` | Routes all incoming requests: serves static pages, proxies CMS API calls to backend, enforces cookie gate, caches maintenance state |
| Config | API configuration | `frontend/src/lib/api-config.ts:1-295` | Extracts credentials/types from env; validates build-v1 vs legacy protocol; shared by all transport consumers |
| Signing | Canonical query | `frontend/src/lib/canonical-query.ts:1-112` | Client-side query canonicalization; must match backend `CanonicalQuery.php` exactly |
| Transport | CMS signed transport | `frontend/src/lib/cms-transport.ts:1-661` | Signs all API requests with HMAC-SHA256; handles retries, error classification, and optional budget observer |
| Client | CMS read client | `frontend/src/lib/cms-client.ts:1-555` | Public read operations for pages, posts, search, navigation; uses transport under the hood |
| Client | CMS admin client | `frontend/src/lib/cms-admin-client.ts:1-302` | Admin operations (create, update, delete); wraps transport with session auth |
| Client | CMS browser client | `frontend/src/lib/cms-browser-client.ts:1-71` | Client-component counterpart; only calls same-origin route handlers |
| Route handler | RSS proxy | `frontend/src/app/api/public/rss/route.ts:1-47` | Server-side RSS feed fetcher; validates query params, forwards to backend |
| Route handler | Jadwal sidang proxy | `frontend/src/app/api/public/jadwal-sidang/route.ts:1-53` | Server-side schedule fetcher; validates query params, forwards to backend |
| Maintenance | Maintenance page | `frontend/src/app/maintenance/page.tsx:1-129` | Shown when backend reports maintenance; uses fail-open cache probe |
| Scripts | Build ledger | `frontend/scripts/build-ledger.mjs:1-219` | Tracks signed request attempts during build; observer pattern for budget |
| Scripts | Client boundary check | `frontend/scripts/check-client-boundary.mjs:1-74` | Post-build static scan — confirms no transport/HMAC/secret markers in client chunks |
| Scripts | ISR manifest check | `frontend/scripts/check-isr-manifest.mjs:1-195` | Validates ISR configuration and prerender consistency |
| Scripts | Secret scanner | `frontend/scripts/scan-secrets.mjs:1-254` | Post-build synthetic-secret scan across `.next` output |

## Server / client import isolation

### Verified clean — HMAC and transport material never enters a client bundle
- Scope: `frontend/src/lib/cms-transport.ts`, `frontend/src/lib/api-config.ts`, `frontend/src/lib/canonical-query.ts`
- Contract: The HMAC shared secret, API key derivations, and raw canonical-query signing logic remain server-only; no client bundle contains any secret or transport module.
- Positive evidence: `frontend/src/lib/server-client-boundary.test.ts:1-70` (source-level boundary — confirms server imports are unavailable to client). `frontend/scripts/check-client-boundary.mjs` (post-build static scan — 88 static files checked, no transport/HMAC/secret markers, observed `[check-client-boundary] OK`). `frontend/scripts/scan-secrets.mjs` (post-build synthetic-secret scan — both 64-hex canaries absent from `.next/static`, `.next/server`, `.next/standalone`, observed `[scan-secrets] PASSED`).
- Negative/adversarial evidence: The boundary test checks both static import paths and dynamic module resolution. The scan scripts use direct string-matching against the synthetic secret values.
- Coverage limit: Dynamic `import()` with user-controlled specifiers is not tested; a deliberately hostile component import would not be blocked by the static scan. The build itself would need to be compromised.

## Cookie and routing contracts

### Verified clean — CMS session-cookie gate uses consistent cookie name, no redirect loop
- Scope: `frontend/src/proxy.ts:16-17,42-55`
- Contract: The proxy reads `SESSION_COOKIE` from `process.env.SESSION_COOKIE` (fallback `web-cms-session`) at `proxy.ts:16-17`, uses it consistently for all CMS backend routing decisions, and the absence or invalidity of the cookie falls through to the public frontend without redirect loops. *(Critic correction: original report cited `api-config.ts` and `cms_session`; actual source is `proxy.ts` env read with `web-cms-session` fallback.)*
- Positive evidence: `frontend/src/proxy.test.ts` (static anchor — 14 tests covering proxy behavior including cookie-based routing, 188 Vitest passed).
- Negative/adversarial evidence: The cookie lookup uses `request.cookies.get(name)` which returns `undefined` for missing/malformed cookies; the proxy defaults to public rendering.
- Coverage limit: Static test anchors only (backend suite failed); Vitest suite passed independently.

### Verified clean — Health URL and public proxy routes are not SSRF/open-redirect vectors
- Scope: `frontend/src/proxy.ts:23-42`, `frontend/next.config.ts:1-116`
- Contract: The health endpoint (`/api/v1/public/health`) and CMS proxy routes (`/api/v1/public/*`) forward requests only to the configured `BACKEND_API_BASE_URL`; no user-supplied URL components can redirect or alter the target origin.
- Positive evidence: `frontend/src/proxy.ts:30-38` — `BACKEND_API_BASE_URL` is a fixed env var; the proxy constructs the target URL by string concatenation of the configured origin + the request pathname, not from user-supplied redirect or Host headers. `frontend/next.config.ts:23-38` — rewrites map URL patterns to fixed paths, not dynamic redirects.
- Negative/adversarial evidence: The proxy does not forward the `Host` header to the backend; backend origin is always the configured env var.
- Coverage limit: If `BACKEND_API_BASE_URL` were overridden at runtime to an attacker-controlled value (env injection), the proxy would forward to that host. This is an environment/secret management concern, not a code defect.

## Maintenance cache

### FE01 — Do not cache failed maintenance probes as healthy
- Severity: Medium
- Confidence: Probable
- Contract at risk: When the backend is unreachable during maintenance, the proxy must serve the maintenance page; a transient failure must not suppress maintenance detection for the full cache TTL.
- Evidence: `frontend/src/proxy.ts:42-88`
- Reproduction or verification: static code-path trace — the proxy maintenance cache stores `isMaintenance: false` with a fresh timestamp on network errors (line 85-88), non-200 status (line 69-71), invalid JSON (line 77-79), and `maintenance !== true` (line 78). The cache TTL is 30 seconds (line 19). Existing tests reset modules between cases; no test exercises a failure → success → failure sequence.
- Existing coverage: `proxy.test.ts` has test isolation that prevents cross-test cache accumulation; no test simulates the cached-failure-to-suppress-detection path.
- Coverage gap: No test verifies that a failed probe leaves the next probe unblocked; all test cases start from a clean module cache.
- Recommendation: Add a test that simulates a failed health probe (network error), then within the 30-second TTL runs a second probe with the backend now in maintenance, verifying the second probe independently reaches the backend rather than returning a cached `false`. Alternatively, never cache non-200 or error responses — only cache an explicit `{maintenance: true}` or `{maintenance: false}` response from a successful (200) health check.

## Route handler input validation

### FE02 — Validate integer/boundary query inputs on same-origin route handlers
- Severity: Medium
- Confidence: Probable
- Contract at risk: Same-origin route handlers must validate query parameters before forwarding to the signed backend; passing fractional or unbounded values through the transport chain wastes a signed request.
- Evidence: `frontend/src/app/api/public/rss/route.ts:19-27`; `frontend/src/app/api/public/jadwal-sidang/route.ts:19-27`
- Reproduction or verification: static inspection — `Number()` passes any in-range finite float (e.g. `page=1.5`, `per_page=2.7`) because only `Number.isFinite` and range checks run, never `Number.isInteger`. The `keyword` (jadwal-sidang) and `source` (RSS) params have no byte-length bound.
- Existing coverage: `frontend/src/app/api/public/jadwal-sidang/route.test.ts:44-57` and `frontend/src/app/api/public/rss/route.test.ts:40-50` cover zero/negative/oversized values but not fractional values, empty keyword, unbounded keyword length, or unknown query keys.
- Coverage gap: No fractional/boundary/length/unknown-key test cases exist.
- Recommendation: Add `Number.isInteger` checks after the `isFinite` range validation. Add byte-length bounds on `keyword` and `source`. Add test cases for `page=1.5`, `per_page=2.7`, `keyword` exceeding the max length, empty `keyword`, and unknown query keys (expect 400).

## Status page credential

### FE03 — Keep the status credential out of the cached URL
- Severity: Medium
- Confidence: Probable
- Contract at risk: The `STATUS_PAGE_TOKEN` credential must never appear in URL-logged or cache-key positions, because these leak secrets to backend access logs, proxy logs, and build infrastructure.
- Evidence: `frontend/src/app/(public)/status/page.tsx:57-66`
- Reproduction or verification: static inspection — the status page sends `STATUS_PAGE_TOKEN` as a query parameter through a Next `fetch` call with `revalidate: 30` (line 61-66). The token becomes part of the request URL stored in backend/proxy access logs and Next fetch-cache metadata. The `export const revalidate = 30` and `getBackendOrigin()` import are new in the delta.
- Existing coverage: None found — the status page has no dedicated test.
- Coverage gap: No test verifies the credential is not URL-logged or cached.
- Recommendation: Change the token transmission from query parameter to `Authorization: Bearer <TOKEN>` header. This prevents the credential from appearing in any URL-logged or cache-key position.

## Release build ledger

### FE04 — Release build ledger observer is unwired to the signed transport
- Severity: Medium
- Confidence: Probable
- Contract at risk: Release builds making signed CMS requests must populate the build ledger so the budget check is meaningful; unwired observers make the ledger a no-op.
- Evidence: `frontend/scripts/build-ledger.mjs:154-171`; `frontend/src/lib/cms-transport.ts:595,661`
- Reproduction or verification: static trace — `createBudgetObserver()` is defined in `build-ledger.mjs:162` and exported, but no caller in the owned frontend source tree passes `onAttempt` to `signedCmsRequestWithRetry`. The `onAttempt` parameter is typed as optional at `cms-transport.ts:595`. After the observed validation build, the `.next/build-ledger.ndjson` file was absent and `checkBudget` would report zero attempts.
- Existing coverage: None.
- Coverage gap: No build-time test verifies the ledger is populated after a build with CMS requests.
- Recommendation: Wire the `createBudgetObserver` callback into the transport layer when `BUILD_BUDGET_TOTAL` or `BUILD_BUDGET_PER_MINUTE` is set to a positive value. Add a build-smoke test that verifies the ledger file exists and contains at least one attempt entry after a build. (Cross-domain context: the workflow itself is CI/release-owned; this finding is the transport/source portion.)

## Verified clean — Next 16 ISR and dynamic declarations

- Scope: `frontend/next.config.ts:1-116`, `frontend/src/app/(public)/**/page.tsx`
- Contract: Static pages declare correct `revalidate` values; dynamic pages use `dynamicParams` or `dynamic = 'force-dynamic'`; no page incorrectly mixes static generation with runtime-only data.
- Positive evidence: `frontend/scripts/check-isr-manifest.mjs` (observed `[check-isr-manifest] OK — source classification + prerender inventory consistent`). The validation build generated 61 static pages with correct revalidate annotations (`1m` for listing pages, slug-based `●` for dynamic routes, `ƒ` for API routes).
- Negative/adversarial evidence: The manifest check validates all route entries against Next.js build output, confirming no declared-static route has missing prerender data and no dynamic route claims to be static.
- Coverage limit: The manifest check is a static analysis of build output; it does not exercise runtime ISR freshness.

## Verified clean — Error classification across public pages

- Scope: `frontend/src/lib/cms-client.ts:470-555`
- Contract: API errors are classified as `ApiAuthError`, contract errors, 404/null, or 5xx/retry; each public page and layout handles these consistently.
- Positive evidence: `frontend/src/lib/cms-client.test.ts` (static anchor — 10 tests including `ApiAuthError`, `required-resource error propagation`, `validation-CI fixture gate`; observed 188 Vitest passed).
- Negative/adversarial evidence: Error classification at `cms-client.ts:470-555` uses instanceof checks against `ApiAuthError` and `ApiContractError`, with fallback to generic error propagation. Tests exercise authentication failures, network errors, and contract validation failures.
- Coverage limit: Static test anchors only; runtime error paths under actual 5xx haven't been independently verified.

## cms-transport.test.ts EOF whitespace

Routed to Security (owns `frontend/src/lib/cms-transport*`). Blank-line-at-EOF on test file is a non-correctness style artifact; no finding warranted from Frontend ownership. cms-types.ts EOF whitespace excluded as non-correctness style artifact under delta-only policy.

## UNVERIFIED

- Route-prefix `EXCLUDED_PREFIXES`/`startsWith` logic: unchanged from base commit; real coverage gap but excluded from confirmed findings per delta-scope policy.
- Whether the Vitest suite exercises every `cms-client.ts` error-branch: static inspection shows coverage for the primary branches; exact line-level coverage unavailable without coverage instrumentation.
