# Verification Evidence

**Assessment date:** 2026-07-27

## Public observations already collected

- Staging frontend `/`: HTTP 200 with CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, and HSTS.
- Staging `/.env`: HTTP 404.
- Shared API unsigned `/api/v1/public/navigation`: HTTP 401, `Missing required signature headers`.
- Shared API invalid build-v1 signature: HTTP 401, `Invalid signature`.
- Shared API `/api/v1/health`: HTTP 200; exact staging origin CORS header and credentials enabled observed.
- Backend response exposes `x-powered-by: PHP/8.3.30`.

No further active probes were run after the environment safety filter interrupted that line of work.

## Commands and results

### Backend signature controls

```text
vendor/bin/phpunit \
  tests/Feature/Middleware/ValidateApiSignatureBuildV1Test.php \
  tests/Feature/Middleware/ValidateApiSignatureBypassTest.php \
  tests/Unit/Support/ApiSignature/SignatureFixtureTest.php
```

Result: **24 tests, 46 assertions — pass**.

### Backend login/logout controls

```text
vendor/bin/phpunit \
  tests/Feature/Api/V1/Auth/LoginTest.php \
  tests/Feature/Api/V1/Auth/LogoutTest.php
```

Result: **10 tests, 30 assertions — pass**.

### Public API/rate limits

```text
vendor/bin/phpunit tests/Feature/PublicApiTest.php
```

Result: **11 tests, 164 assertions — pass**.

### Updater controls

```text
vendor/bin/phpunit \
  tests/Feature/Updater/PrivateRepoInstallPathTest.php \
  tests/Feature/Updater/V2/PackageManifestValidatorTest.php \
  tests/Feature/Updater/CpanelReleaseInstallerTest.php \
  tests/Feature/Updater/CpanelReleaseInstallerShellWhitelistTest.php
```

Result: **43 tests, 94 assertions — pass**.

### Post/content controls

```text
vendor/bin/phpunit \
  tests/Feature/Api/V1/Admin/PostCrudTest.php \
  tests/Feature/PostObserverTest.php \
  tests/Feature/WpEditorContentPersistenceTest.php
```

Result: **12 tests, 91 assertions — pass**.

### Frontend signed transport/proxy boundary

```text
npm test -- \
  src/proxy.test.ts \
  src/lib/cms-transport.build-v1.test.ts \
  src/lib/server-client-boundary.test.ts
```

Result: **3 files, 50 tests — pass**.

### Frontend HTML sanitizer

```text
npm test -- src/lib/sanitize-html.security.test.ts
```

Result: **1 file, 3 tests — pass**.

### Dependency audits

```text
composer audit --locked --no-interaction
```

Result: **No security vulnerability advisories found**.

```text
npm audit --omit=dev --json
```

Result: **17 advisories in the source production dependency tree** (2 low, 6 moderate, 9 high). Deployment reachability was reviewed against `.next/standalone`; see findings.

## Excluded experiment

`backend/tests/Feature/Updater/V2/MaliciousTarTest.php` was created during the assessment but did not exercise `RunSystemUpdate`, `ArtifactVerifier`, or production extractors and did not cover link member types. Its one passing run was excluded from evidence, and the file was deleted following user approval. `/tmp/absolute.txt` was checked and is absent.

## Blocked evidence

- Presence-only result for staging Node `BACKEND_API_SHARED_SECRET` and `BACKEND_API_BUILD_SHARED_SECRET`.
- Disposable authenticated `admin_it` browser session or operator-executed results for session rotation, logout invalidation, CSRF, role matrix, and effective cookie attributes.
- Live administrator response-header capture.
