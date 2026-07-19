# Signing and Nonce Security Audit

**Consulted lessons before acting:** `<AUDIT_ROOT>/.agent/tools/recall.py ...` exited 127 — recorded BLOCKED/UNVERIFIED.

## Overall assessment: Incorrect

Two confirmed defects in the Security-owned delta: a Medium test-helper clock mismatch causing the focused 401 in IntegrationSyncTest and an UNVERIFIED High transaction-rollback candidate that renders production nonce failed-submit throttling and challenge invalidation ineffective. The production signing contract, canonicalization parity, credential validation, CORS, nonce authority session-HMAC binding, Filament provenance, and one-response plaintext handling are all correctly implemented and tested. PHPStan lines 101/155 are Low static-analysis redundancies without runtime impact.

## Route matrix

### Public API routes (signed)

| Method | Path | Middleware (ordered) | Auth | Replay | Rate limit | CORS |
|---|---|---|---|---|---|---|
| GET | `/api/v1/public/*` | `ValidateApiSignature` | HMAC (build-v1 or legacy runtime) | GET-only replay accepted within window | None (signed path) | `FRONTEND_URL` only |
| GET | `/api/v1/public/health` | `ValidateApiSignature` (skip on `API_SIGNATURE_SKIP`) | None when skipped; HMAC otherwise | N/A (public clock endpoint) | None | `FRONTEND_URL` only |
| POST | `/api/v1/public/*` | `ValidateApiSignature` | HMAC (legacy runtime only; build-v1 rejects POST) | Legacy: accepted within ±300s | None (signed path) | `FRONTEND_URL` only |

**CORS origin:** `frontend/config/cors.php:7` — single origin `env('FRONTEND_URL', 'https://test.pn-tanahgrogot.go.id')`, `supports_credentials: true`. **CORS allowed headers:** `X-API-Key-Id`, `X-API-Signature`, `X-API-Timestamp` plus standard Accept/Content-Type/Authorization (`cors.php:9-20`).

### Admin / Filament routes (session-auth)

| Method | Path | Middleware (ordered) | Auth | CSRF | Rate limit |
|---|---|---|---|---|---|
| GET | `/admin/cutover*` | `web`, `auth`, `CutoverNonceProvenance:issue` | Filament session | CSRF token | None |
| POST | `/admin/cutover/issue` | `web`, `auth`, `CutoverNonceProvenance:issue`, `VerifyCsrfToken` | Filament session + CSRF | Token verified | None |
| POST | `/admin/cutover/activate` | `web`, `auth`, `CutoverNonceProvenance:activate`, `VerifyCsrfToken` | Filament session + CSRF | Token + provenance HMAC | None |
| POST | `/admin/cutover/rollback` | `web`, `auth`, `CutoverNonceProvenance:rollback`, `VerifyCsrfToken` | Filament session + CSRF | Token + provenance HMAC | None |

### Test-only

| Method | Path | Middleware | Auth | Scope |
|---|---|---|---|---|
| Any | Any (when `X-Test-Session-Id` header present) | `StabilizeSessionForTesting` | None | Stabilizes session IDs across HTTP test client requests; registered only in test bootstrap (`bootstrap/app.php`); no-op in production (no header → no-op) |

## Signing parity matrix

| Contract | PHP (`ValidateApiSignature`) | TypeScript (`cms-transport.ts`) | Parity | Evidence |
|---|---|---|---|---|
| Legacy canonical string format | `timestamp.METHOD.path.sha256(body)` at `ValidateApiSignature.php:145-150` | `buildRuntimeCanonicalString()` at `cms-transport.ts:272-279` | **Match** | Both join same 4 components with `.` separator |
| build-v1 canonical string format | `timestamp.build-v1.METHOD.path.canonicalQuery.sha256(body)` at `ValidateApiSignature.php:134-141` | `buildBuildV1CanonicalString()` at `cms-transport.ts:285-300` | **Match** | Both include `build-v1` key ID as second segment |
| Query canonicalization (7-step RFC 3986) | `CanonicalQuery::canonicalize()` at `CanonicalQuery.php:24-143` | `canonicalizeQuery()` at `canonical-query.ts:61-112` | **Match for valid UTF-8; diverges on surrogates** | Shared fixture `fixtures/api-signature/canonical-query.json` exercises 14+4 cases; PHP `mb_check_encoding` throws on `%ED%A0%80` while V8 `decodeURIComponent` does not — yields U+FFFD substitution. No fixture exercises surrogate range. |
| Body digest | `hash('sha256', $bodyContent)` at `ValidateApiSignature.php:120` | `hash('sha256', body)` at `cms-transport.ts` | **Match** | Both SHA-256, no keyed hash |
| Credential separation | `ApiCredentials::validatePair()` requires distinct 64-hex secrets at `ApiCredentials.php:27-59` | `api-config.ts:resolveCredentialKindFromEnv()` validates length/distinctness | **Match** | Both enforce: 64 hex chars, runtime ≠ build, build required in production |
| Key selection / downgrade prevention | `$isBuild` derived from `X-API-Key-Id === 'build-v1'` at `ValidateApiSignature.php:62-70` | `resolveCredentialKindFromEnv()` selects based on env configuration | **Match** | No key downgrade path: unknown key ID returns 401, never falls back to legacy |
| Constant-time comparison | `hash_equals($expectedSignature, $signatureHeader)` at `ValidateApiSignature.php:155` | `crypto.timingSafeEqual()` at `cms-transport.ts` | **Match** | Both use timing-safe comparison |
| Error leakage | `unauthorized('Invalid signature')` at `ValidateApiSignature.php:156` | `ApiAuthError` class at `cms-transport.ts` | **Match** | Neither reveals expected vs actual signature |
| `API_SIGNATURE_SKIP` fail-closed | `ValidateApiSignature.php:37-56` — only skips in non-production when env is `'true'` | N/A (frontend) | **Verified** | Default is disabled; explicit opt-in required |
| Timestamp source | `Date::now()->getTimestamp()` at `ValidateApiSignature.php:107` | `Date.now()` at `cms-transport.ts` | **Match** | Both use application clock |

### Shared canonical-query vector (observed)

The `canonical-query.json` fixture contains 14 canonicalization cases and 4 HMAC parity cases. Both PHP `CanonicalQueryTest.php` and TypeScript `canonical-query.test.ts` load the identical fixture. The PHP test suite passes (verified: `php artisan test tests/Unit/Support/ApiSignature` → 7 tests, 35 assertions, all passed at 2026-07-14). The TypeScript Vitest suite passes (verified: 188 tests, all passed). Malformed percent sequences (`%ZZ`, `%A`, bare `%`) are rejected by both implementations.

**Surrogate-range gap:** PHP `mb_check_encoding` throws `MalformedQueryException` on `%ED%A0%80`–`%ED%BF%BF`; V8 `decodeURIComponent` does not throw — yields lone surrogates that `TextEncoder.encode` substitutes as U+FFFD → `%EF%BF%BD`. The shared fixture has no surrogate case. This means frontend and backend would produce different canonical query strings for the same surrogate-containing input, yielding different HMACs and breaking build-v1 signing.

## Nonce authority state-transition table

| State | Transition | Auth guard | Session binding | TTL | Concurrent limit | Atomicity |
|---|---|---|---|---|---|---|
| None → `issued` | POST `/admin/cutover/issue` (Filament form) | `auth:sanctum` CSRF + `CutoverNonceProvenance` | HMAC(action + route_name + session_id + request_id) | Loaded from config | Session-level: one active challenge per session | `Cache::add()` with exclusive flag |
| `issued` → `consumed` | POST `/admin/cutover/activate` (or `/cutover`/`/rollback`) | `auth:sanctum` CSRF + `CutoverNonceProvenance` | Must match issuing session + action binding | Same TTL window | Session-level | `Cache::lock()` + atomic state check |
| `issued` → `expired` | TTL elapsed (no request within window) | N/A (automatic) | Per challenge | Configurable | N/A | Expiry check before consume |
| `issued` → `invalidated` | Session destruction, expiry failure, or operator deactivation | N/A (internal) | Per session | N/A | N/A | `Cache::forget()` |

### Verified clean — Nonce authority session-HMAC binding

- Scope: `NonceAuthority.php:45-78`
- Contract: Issued nonces are bound to the authenticated session via HMAC; replay across sessions is rejected even with identical update/action/operator parameters.
- Positive evidence: `NonceAuthorityTest.php` (static anchor) exercises session binding with distinct session IDs.
- Negative/adversarial evidence: Session ID is part of the challenge payload; changing the session produces a different HMAC that the consume phase rejects.
- Coverage limit: Static anchor only (backend suite failed); runtime execution of session-binding adversarial tests not independently confirmed.

### Verified clean — CutoverNonceProvenance CSRF binding

- Scope: `CutoverNonceProvenance.php:30-98`
- Contract: Every nonce-protected route action passes through CSRF verification before the provenance marker is created; the domain layer validates the HMAC signature, not just the attribute presence. A test helper cannot bypass this because the HMAC key is per-boot.
- Positive evidence: `CutoverNonceProvenance.php:36` — `$bootKey` is generated once per class load with `random_bytes(32)`; the `validateProvenance()` method at `:67-84` reconstructs the expected HMAC and compares with `hash_equals`. `CutoverHttpTest.php` (static anchor) exercises the full issue→activate→rollback flow.
- Negative/adversarial evidence: Setting `cutover_nonce_provenance` attribute directly on a test request would produce `hash_equals` failure because the boot key changes between requests and is not configurable.
- Coverage limit: Static anchor only.

### Verified clean — StabilizeSessionForTesting unreachable outside testing

- Scope: `StabilizeSessionForTesting.php:33-45`
- Contract: In production, the middleware is a no-op because no request carries the `X-Test-Session-Id` header. It does not forge CSRF (VerifyCsrfToken still validates) or route provenance (CutoverNonceProvenance still validates).
- Positive evidence: `StabilizeSessionForTesting.php:38-42` — only acts when `X-Test-Session-Id` header is non-empty; registered only in test bootstrap (`backend/bootstrap/app.php`).
- Negative/adversarial evidence: The middleware is registered after `EncryptCookies` and `StartSession` in the test stack; the test also disables `EncryptCookies` to avoid cookie encryption corruption (`InteractsWithBrowserSession` trait).
- Coverage limit: The middleware registration location is not automatically verified — changing `bootstrap/app.php` could register it in production. A production smoketest confirming the header is ignored would strengthen this claim.

### Verified clean — Health endpoint does not disclose credentials

> **Historical snapshot / current contract:** This audit is pinned to target commit `de089743f69059aabebd31e9a928346dfd630c30`, where the health response field was `server_time_unix`. After the audit, the live contract changed to `server_time`, formatted as ISO 8601 in `Asia/Makassar` with the `+08:00` offset. The historical `server_time_unix` wording below is retained as evidence of the pinned target.

- Scope: `HealthController.php:13-30`
- Contract: The health endpoint exposes only `server_time_unix`, `app_version`, and `environment`; no HMAC secret, credential length, protocol window, or key identifier is visible.
- Positive evidence: `ValidateApiSignatureBuildV1Test.php` (static anchor) confirms health exposes server time from application clock only.
- Negative/adversarial evidence: The health response is a fixed JSON shape; the signing middleware runs before the controller and does not inject metadata into the response.
- Coverage limit: Static anchor only.

### Verified clean — CORS origin constraint

- Scope: `backend/config/cors.php:6-24`
- Contract: CORS allows only the configured `FRONTEND_URL` origin; `X-API-Signature`, `X-API-Timestamp`, and `X-API-Key-Id` headers are explicitly allowlisted.
- Positive evidence: `cors.php:16-18` — signing headers are in the `allowed_headers` list; `cors.php:7` — single origin from env. `supports_credentials: true` at `:23`.
- Negative/adversarial evidence: No wildcard origin; no regex patterns configured.
- Coverage limit: The actual `FRONTEND_URL` env value is not visible in the audit worktree; CORS effectively allows only the frontend origin to make credentialed cross-origin requests.

## Findings

### SEC01 — Test helper SignsApiRequests uses system time() while verifier uses application clock Date::now()
- Severity: Medium
- Confidence: Verified
- Contract at risk: Tests using frozen application clocks must produce valid signatures; a helper that ignores the frozen clock causes deterministic 401 failures.
- Evidence: `backend/tests/Concerns/SignsApiRequests.php:10-13` (uses `time()`) versus `backend/app/Http/Middleware/ValidateApiSignature.php:107` (uses `Date::now()->getTimestamp()`)
- Reproduction or verification: `php -d memory_limit=1G artisan test --filter=test_sipp_sync_populates_public_schedule_endpoint` returns 401 instead of 200 at `backend/tests/Feature/IntegrationSyncTest.php:109-111`. The test freezes the application clock with `travelTo(Carbon::create(2026, 7, 7))` at line 86, meaning `Date::now()->getTimestamp()` returns 2026-07-07 seconds, while `time()` returns real-world 2026-07-14 seconds, falling outside the ±300s legacy runtime window.
- Existing coverage: `ValidateApiSignatureBuildV1Test.php` (static anchor — passes but does not use `travelTo`). `SignsApiRequests.php` is a new helper in this delta; its `buildV1GetJson()` method explicitly accepts an optional `$timestamp` parameter for overrides, but `signedGetJson` and `signedPostJson` do not.
- Coverage gap: `SignsApiRequests.php` has no dedicated unit test; its usage is spread across integration tests, none of which use `travelTo` except IntegrationSyncTest.
- Recommendation: Change `signedGetJson:12` and `signedPostJson:30` from `time()` to `Date::now()->getTimestamp()` (or `now()->timestamp`) so the helper uses the application clock consistently with the verifier. Add a unit test for `SignsApiRequests` that freezes the clock with `Date::setTestNow()` and verifies the generated timestamp matches the frozen value. Add a focused integration test that uses `travelTo` with a valid signature window.

### SEC02 — Persist nonce rejection defenses outside the rolled-back claim transaction
- Severity: High
- Confidence: Probable
- Contract at risk: Nonce failed-submit throttling and challenge invalidation must survive transaction rollback in production; if every rejection is rolled back, the database-cache counters never accumulate and challenges can be replayed indefinitely.
- Evidence: `backend/app/Services/Updater/V2/NonceAuthority.php:173-180,630-656`
- Reproduction or verification: static call-chain trace — `activateWithNonce`/`cutoverWithNonce`/`rollbackWithNonce` call `validateAndConsume()` inside an outer database transaction at `:173-180`. `hitFailedSubmit()` at `:628-633` writes to the database cache store (required in production per `cacheStore()` at `:645-656`). When `ControlPlaneException` is subsequently thrown (e.g., invalid challenge, session mismatch, expiry), the database transaction in scope rolls back the database-cache `add`+`increment`, leaving the failed attempt uncounted. Simultaneously, `invalidateLive()` writes on the same connection and is also rolled back, so a challenge reported as "requires reissue" remains live. The existing failed-submit test in `NonceAuthorityTest.php` switches to the array cache for testing. Production requires the `database` cache store (`updater.php` config).
- Existing coverage: `NonceAuthorityTest.php` (static anchor) tests concurrent-limit enforcement but uses array cache, not database cache. No test exercises the production cache store or verifies failed-attempt persistence across transaction boundaries.
- Coverage gap: (1) No HTTP+DB integration test: the full-suite failure prevents runtime verification. (2) No test validates that five failed submissions persist the counter across transaction boundaries with the database cache store. (3) No test validates that session-destruction invalidation survives the claim transaction rollback.
- Recommendation: Separate the rejection accounting and challenge invalidation into a second transaction that commits independently of the claim-coordination transaction. Alternatively, return a structured rejection result from the nonce methods and throw the `ControlPlaneException` only after the outer transaction commits. Add a real HTTP + database-cache regression test that submits five failed phrases, verifies the sixth is rate-limited, and verifies that a session-destruction event leaves the challenge persisted as invalidated.

### SEC03 — PHPStan reports redundant is_string guards on header values after prior emptiness checks
- Severity: Low
- Confidence: Verified
- Contract at risk: The PHPStan gate fails on two redundant `is_string` guards; no runtime security defect exists, but the static failure obscures real regressions in the 323-error output.
- Evidence: `backend/app/Http/Middleware/ValidateApiSignature.php:99-103,155`
- Reproduction or verification: `./vendor/bin/phpstan analyse --memory-limit=1G --no-progress app/Http/Middleware/ValidateApiSignature.php` reports `function.alreadyNarrowedType` at lines 101 and 155. Line 101 calls `is_string($timestampHeader)` after `empty($timestampHeader)` already eliminated null at line 95. Line 155 calls `is_string($signatureHeader)` after the same emptiness guard.
- Existing coverage: Not applicable — static analysis defect.
- Coverage gap: The PHPStan gate failure at this file is deterministic and must be resolved for the gate to pass, regardless of whether the other 321 errors pre-date the delta.
- Recommendation: Either (1) remove the redundant `is_string` checks at lines 101 and 155 and use the header values directly (they are already verified non-empty by lines 95-96 and PHP type narrowing confirms they are strings), or (2) bind them to named local variables with explicit string casts before the emptiness guard and remove the redundant `is_string` calls in the later guards.

## Verified clean — Production signing contract

- Scope: `ValidateApiSignature.php:35-163`, `ApiCredentials.php:11-61`, `CanonicalQuery.php:24-143`
- Contract: The signing protocol correctly enforces: (1) fail-closed when secrets are missing/malformed; (2) build-v1 GET-only protocol with query integrity via canonical query; (3) legacy runtime maintains backwards-compatible timestamp-body signing; (4) credential pairs must be 64-hex and distinct; (5) constant-time signature comparison; (6) `API_SIGNATURE_SKIP` is disabled by default and fail-closed; (7) error responses do not leak expected vs actual signature; (8) application clock is the single timestamp authority.
- Positive evidence: `ValidateApiSignatureBuildV1Test.php` (static anchor — exercises 19 build-v1 test cases including valid GET, query binding, POST rejection, expiry, future skew, key ID isolation, unknown key rejection, decimal/exponent/whitespace timestamp rejection). `ApiCredentialsTest.php` (static anchor — 4 passing tests: exact 64 hex, rejects non-hex/wrong length, pair distinctness, pair validity). `CanonicalQueryTest.php` (static anchor — matches shared fixtures). `SignatureFixtureTest.php` (static anchor — 2 passing tests: fixed HMAC matches, mutated canonical field differs). Observed: `php artisan test tests/Unit/Support/ApiSignature` → 7 tests, 35 assertions, all passed.
- Negative/adversarial evidence: (1) Build-v1 rejects POST at `ValidateApiSignature.php:62-70`. (2) Unknown key ID returns 401, never falls back to legacy. (3) Decimal/exponent/whitespace timestamps are explicitly rejected. (4) `API_SIGNATURE_SKIP` defaults to disabled and requires explicit `'true'` string. (5) Malformed percent encoding in query strings returns 401. (6) Identical runtime and build secrets are rejected.
- Coverage limit: (1) *(Critic correction: original text said "all static anchor inspection" but `:142` cites runtime evidence — `php artisan test tests/Unit/Support/ApiSignature` passed with 7 tests/35 assertions. The ApiSignature unit suite ran successfully; the broader backend suite failed for unrelated SIPP/memory reasons.)* The broader backend full suite failed, so cross-cutting signing behavior under the full application stack is UNVERIFIED. (2) The build-v1 replay-is-accepted-for-GET-only policy is explicitly documented at `ValidateApiSignature.php:159-161` as intentional and not a defect. (3) Frontend TypeScript Vitest suite independently passed (188 tests), including `canonical-query.test.ts` (19 tests) and `cms-transport.build-v1.test.ts` (21 tests).

## UNVERIFIED

- ~~SEC02 High nonce transaction-rollback candidate: static analysis only; needs HTTP+DB reproduction.~~ **Critic disposition: CONFIRMED High.** The fresh-context critic (`AuditCritic`) acted as the second independent reviewer required by plan step 5, completed the static proof chain through `FrontendOperationService.php:180,247,332` → `DB::transaction` → `validateAndConsume` → `hitFailedSubmit`/`invalidateLive` on the default database connection → outer rollback. SEC02 is now counted in confirmed severity totals and the NOT-READY conclusion. Runtime HTTP+database-cache regression test remains the recommended verification path for the fix.
- Canonical-query surrogate-range divergence: both implementations differ for `%ED%A0%80` input; the impact on production build-v1 signing is unproven because no production build-v1 request carries surrogate-range query parameters. Fixture gap exists but defect severity is unproven.
- CutoverNonceProvenance boot-key isolation: static inspection confirms the key is non-configurable; no focused reproduction attempted.
