# Dependency Security Remediation Verification

## Scope and State

- Date: 2026-10-26.
- Branch: `feature/dependency-security-remediation`.
- Worktree: `/Users/macbook/Developer/php/web-cms-security-remediation`.
- Base: `505d5a64da78fd09045cdc706e143dd22dccc296`.
- User authorization: separate dependency remediation after homepage slider preflight, not slider implementation or production deployment.
- State: **Hooks remediation in progress, scope approved**. The user authorized fixing all 17 findings and requested proceeding without a checkpoint commit or push. No commit or integration is approved.

Dependency changes affect `frontend/package.json`, `frontend/package-lock.json`,
and `backend/composer.lock`. The approved scope now also includes affected
frontend source files and regression tests. Existing assertions, thresholds,
API contracts, deployment settings, React, and Laravel/Filament major versions
remain unchanged. No exploit testing was performed.

## RED Evidence

Before dependency changes, audits against this worktree's committed lockfiles
failed: npm reported 10 vulnerabilities, including one critical; Composer
reported the Symfony YAML advisory `PKSA-xz3r-9gp4-4m1z`. Both commands exited 1.
These audit failures are the regression seam for this dependency-only change.

The original checkout's installed Composer tree was stale: installed Filament
4.12.8 and HTTP Foundation 7.4.18 differed from locked versions 4.15.2 and
7.4.21. Their existing lockfile entries already contained fixes. They did not
require additional lockfile updates. The original installed-tree audit must not
be confused with the locked dependency audit.

## Targeted Updates

| Dependency | Before | After |
| --- | --- | --- |
| Next.js and eslint-config-next | 16.3.8 | 16.4.3 |
| Vitest and coverage-v8 | 5.0.0 | 5.0.5 |
| shadcn CLI, resolved | 4.21.0 | 4.22.1 |
| Symfony YAML | 7.4.13 | 7.4.21 |
| eslint-plugin-react-hooks, existing override | 7.0.1 | 7.1.1 |
| body-parser | 2.3.0 | 2.4.0 |
| undici | 7.29.1 | 7.30.1 |
| fast-uri | 3.1.8 | 3.1.9 |
| ip-address | 10.7.3 | 10.7.5 |
| Zod, shared | 4.6.2 | 4.6.7 |

The updated shadcn release no longer retains its nested Zod 3 dependency.
Related Next/Vitest toolchain and platform-specific packages were resolved by
npm. No blanket major upgrade, new override, audit ignore, `audit fix --force`,
or hand-edited lockfile was used. Backend lockfile package-version changes are
limited to Symfony YAML.

Official Next.js and Composer documentation was consulted through Context7.
The installed Next.js 16.4.3 upgrade guide was also read. Existing React 19.2.8
and ESLint 9 remain compatible; no application migration or codemod was needed
for the tested minor/patch dependency updates.

## Verification Results

| Check | Actual result |
| --- | --- |
| `npm ci --ignore-scripts --no-fund` | PASS, clean install in new worktree |
| `composer install --no-interaction --no-scripts --no-plugins` | PASS, clean install from lockfile |
| npm full and production audits | PASS, zero vulnerabilities, both exit 0 |
| Composer installed and locked audits | PASS, no advisories, both exit 0 |
| Frontend full tests with V8 coverage | PASS after Hooks pin correction, 145 files and 1,433 tests; 77.36% lines and 68.07% branches |
| Backend full tests with PCOV coverage | PASS, 1,516 tests, 8,209 assertions; 87.4% lines; duration 140.78s |
| Backend Unit timing without coverage | PASS, 186 tests, 570 assertions; real 3.33s |
| Frontend typecheck | PASS after Hooks pin correction |
| Frontend lint | FAIL after Hooks pin correction: 17 errors across 12 unchanged source files |
| Frontend API-type check | PASS, committed frontend spec/types agree |
| Pint | PASS |
| Larastan/PHPStan | PASS with process memory limit 1 GB, no errors |
| Composer validation | PASS standard validation; existing `@dev` constraint warning remains |
| Next.js validation build | PASS using webpack before Hooks pin correction; no live backend required |
| Client-boundary check | PASS, 160 static files scanned |
| ISR-manifest check | PASS, classification and prerender inventory consistent |
| Artifact secret scan | PASS for two synthetic canaries, four pattern variants |
| Build request-budget status | PASS command result, zero recorded attempts; not live-backend load evidence |
| Standalone HTTP smoke | PASS, public homepage and CMS login both return 200 HTML |

Backend coverage used SQLite in-memory, PHP 8.3.35, PCOV 1.0.12, and parent
`php -d memory_limit=1G -d pcov.enabled=1 artisan test --coverage --min=75`.
Unit timing disabled PCOV and Xdebug using process-only flags. Frontend used
Node 24.17.0, npm 12.0.2, and Vitest 5.0.5. No coverage includes/excludes or
thresholds changed. Frontend meets the 75% line floor but misses the existing
80% line and 75% branch targets; this is not represented as target compliance.

## Environment Issues Resolved Without Source Changes

- Packagist audit requests timed out twice. The mandatory loop-breaker ran; an IPv4 reachability check succeeded, and process-only `COMPOSER_IPRESOLVE=4` allowed both audit modes to complete. No audit was ignored or reported passing while the network was unavailable.
- A fresh worktree has no backend `.env`. The first full Artisan run met assertions but emitted missing-file warnings. An ignored local test-only `.env`, containing no production credentials, fixed setup; the full coverage suite was rerun and reported 1,516 passed without those warnings.
- PHPStan initially exhausted a 128 MB worker limit. The rerun used its supported `--memory-limit=1G` option and passed, with no configuration or baseline suppression changes.
- Client-boundary verification initially lacked build output. It was rerun successfully after the validation build.
- Secret scanning initially refused an environment without configured secret patterns. The validation build was repeated with two synthetic canaries, followed by a successful scan of static, server, and standalone output. This proves canary non-leakage only, not a scan using production secrets.
- Strict Composer validation exits 1 on the pre-existing unbounded `web-cms/updater: @dev` warning. Standard validation exits 0. The sealed updater dependency policy was not changed to silence that warning.

## Limits and Handoff

- Clean installs disabled lifecycle scripts/plugins initially. Normal deployment lifecycle hooks and cPanel release packaging were not exercised.
- MySQL CI, production PHP/Node runtime compatibility, authenticated browser login, and live-backend release builds were not run.
- The local standalone smoke used the validation build, no authenticated API mutations, and stopped its temporary server afterward. It is not release approval.
- Homepage slider work and its uncommitted documents remain in the original checkout. No automatic merge or change to that installed dependency tree occurred.
- The slider's confirmed-static PNG/WebP inspection capability remains a separate unresolved requirement. Dependency remediation does not authorize expanding that feature's scope.
- No commit, remote push, release, migration on development/production databases, or deployment was performed.

## Independent Review

Two read-only review rounds identified and verified the following:

1. The existing Hooks override 7.0.1 did not satisfy updated eslint-config-next's `^7.1.0` dependency range. A semver assertion reproduced this mismatch before editing; the override and generated lock now resolve 7.1.1, which satisfies the range. The reviewer confirmed no other package version changed during this follow-up.
2. The corrected plugin enables stricter recommended `react-hooks/set-state-in-effect` and `react-hooks/refs` checks. Actual `npm run lint` now reports 17 errors across 12 existing application files. Earlier lint PASS evidence applied to the old 7.0.1 override and is not current-snapshot evidence.
3. The reviewer confirmed the dependency/security objectives otherwise hold, but the branch cannot merge with a failed lint gate. No application refactoring, rule suppression, assertion changes, or rollback to an incompatible pin was performed.

Affected areas include collection editing, menus, Media Library selection,
editor image/gallery settings, schedule/RSS widgets, translation, authentication,
and resource/pagination/settings hooks. The user explicitly approved this
application-level scope expansion, preserving behavior with tests.

The full frontend coverage suite, typecheck, API-type check, and both npm audits
were rerun after the pin correction and passed. The remaining lint failure is
not waived by those results. The reviewer did not run application tests/builds
and did not independently verify registry tarball integrity.

## Approved Hooks Remediation Progress

The shared resource, pagination, and settings hooks now derive loading from
request generations. Dependency, URL, and auth-gate changes expose pending
state immediately; effects only initiate reads and commit asynchronous results.
Latest fetcher/options refs are synchronized after commit rather than during
render. No timer or microtask was added to conceal synchronous state updates.

Focused RED tests reproduced stale loading/error on changed inputs. A media
filter-session RED test reproduced an old response overwriting new results;
a gallery parent-close RED test reproduced unreleased object URLs. The fixes
use session ownership and cancellation, retaining existing UI assertions.

Current evidence, before the final two form changes:

- Shared hooks: 37 tests pass, including save gates, stale-response rejection,
  latest committed options, and failed-refresh row retention. Focused lint and
  typecheck pass.
- Full frontend coverage run: 147 files, 1,446 tests passed, 77.56% lines and
  68.46% branches. Four additional shared-hook tests passed afterward; the full
  suite must be rerun for the final snapshot.
- Full lint reduced the original 17 findings to two existing form-reset
  findings: collection editing and image settings. Their regression tests are
  being prepared separately before production edits.
- Validation build passes after the hook/component changes made so far.
  Full/production npm audits remain clean. API types, client boundary, ISR
  manifest, and synthetic-canary artifact scanning pass.
- A focused reviewer raised a possible pagination-clamp settlement issue.
  Source inspection rejects it: returning from `.then()` still executes
  `.finally()`, which settles the request key. No speculative change was made.
- Pre-existing envelope-to-bare-payload metadata behavior and existing
  exhaustive-deps suppressions were not expanded or silently changed.

The second reviewer round on the component changes found two confirmed
issues, both fixed with pinned tests:

1. The remembered-language preference reacted to cross-tab storage events
   without a corresponding resume attempt, which could strand the control on a
   permanent loading state. The storage subscription was removed, restoring the
   original read-once-per-document-load semantics; a test fires a storage event
   and asserts the control stays idle.
2. Unmounting the media-library and gallery dialogs on close removed Radix's
   exit animation. Both dialogs now keep the Radix Dialog mounted while closing
   and remount their session on the next open (episode key) or on a real
   content/filter change. Closing still cancels pending uploads and releases
   object URLs through a close effect without state updates.

Reviewer suggestions for the media and menus session guards were assessed:
existing tests already pin the stale-response drop, reopen reset, retry, and
seq-guard paths; the menus picker loading/retry path is exercised through the
page suite. A third candidate (canvas-recreated gallery `initial` identity) was
confirmed as pre-existing parity and additionally hardened: the session key now
tracks content, not object identity.

Final snapshot after all Hooks fixes:

- Full frontend suite: 149 files, 1,463 tests passed; 77.73% lines and 68.85%
  branches (V8 coverage).
- Full lint: PASS, zero errors; all 17 original findings resolved. Typecheck:
  PASS.
- Validation build: PASS. Synthetic-canary artifact secret scan, client
  boundary, ISR manifest, and full/production npm audits: PASS.
- Standalone HTTP smoke after the final build: public homepage and CMS login
  both return 200 HTML; disposable server stopped.

The final review returned a clean merge-intent verdict and five nit/low-risk
findings. Applied: removed a duplicate unmount guard in the gallery dialog;
memoized the image-settings source comparison; documented the identity-stable
expectation on the gallery `initial` prop; gated the translation resume attempt
on the same render-time snapshot the pending state derives from, closing the
noted mount-window divergence candidate. Declined with rationale: folding the
gallery close-and-reset away would lose the immediate visual reset parity
during the Radix exit animation, and existing tests pin that path. One prior
reviewer claim (pagination clamp stranding) was re-verified and retracted: the
`.finally` settle runs regardless of the clamp's early return.

After those follow-ups: full suite 149 files / 1,463 tests passed, full lint
zero errors, typecheck PASS, `git diff --check` clean.

The backend, dependency manifests, thresholds, API contracts, and deployment
settings remain untouched by the Hooks scope. Nothing is merged, committed,
pushed, or deployed.
