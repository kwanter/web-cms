# Dependency advisory triage — 2026-11-09

Scope: the dependency state of `master` at `3b983659`. Neither lockfile was
touched by the commits in this session:

```
$ git diff --stat a434b3cd HEAD -- frontend/package-lock.json \
    backend/composer.lock
(empty)
```

Every finding below therefore predates this session's work.

Two separate populations, and the smaller one is the noisier:

- 6 Dependabot alerts, all dev-only in `frontend/package-lock.json`.
- 11 Composer advisories across 6 **production** Symfony packages, which
  Dependabot never surfaced because the repo has no `.github/dependabot.yml`
  and the alerts API only covers `frontend/package-lock.json`.

The headline is not the 6 alerts. It is that the 11 Composer advisories are
the reason the backend workflow has failed at step 1 on every commit since
2026-11-07, skipping PHPUnit, PHPStan, Pint, Gitleaks and the API-drift
check.

## 1. Why the backend has been red

```
$ composer audit --no-interaction
Found 11 security vulnerability advisories affecting 6 packages:
exit=1
```

`backend.yml` ran `composer audit` as its first step, so nothing after it
executed (it now runs last; see §7):

Each row below was checked with
`gh run view <id> --json jobs`, not inferred from the run conclusion:

| Run (sha)      | Created             | Conclusion | Failing step          |
|----------------|---------------------|------------|-----------------------|
| `175b03c5`     | 2026-11-07T16:19:58Z| failure    | Composer audit        |
| `fca24eb0`     | 2026-11-08T01:38:03Z| failure    | Composer audit        |
| `ef34bff5`     | 2026-11-08T14:00:37Z| failure    | Composer audit        |
| `a434b3cd`     | 2026-11-09T02:56:27Z| failure    | Composer audit        |
| `3b983659`     | 2026-11-09T15:22:44Z| failure    | Composer audit        |
| `8003429b`     | 2026-11-07T16:18:11Z| success    | —                     |

The streak is five consecutive failures, starting 107 seconds after the last
green run — so "every commit since 2026-11-07" is true from 16:19:58Z, not
from the start of that day. Earlier on 2026-11-07 the branch alternated:
`8665ca30` (12:41Z) failed at **API spec drift check**, `a834aada` (13:11Z)
was green, `bda4510c` (13:30Z) failed at Composer audit, `8003429b` (16:18Z)
was green. Spec drift is therefore a recurring failure mode here, not a
one-off.

So the backend had no CI coverage for two days, and the backend changes
pushed in this session (`fb7d55d9`: enums, publication normalisation) were
verified only by a local `composer test` run — 1712 tests — not by CI.

## 2. Composer: 11 advisories, all production dependencies

None are `require-dev`. All are Symfony 7.4.x:

| Package                  | Installed | Affected 7.4 window | Patched by |
|--------------------------|-----------|---------------------|------------|
| symfony/html-sanitizer   | 7.4.20    | `>=7.4.0,<7.4.23`   | 7.4.23     |
| symfony/http-foundation  | 7.4.21    | `>=7.4.0,<7.4.23`   | 7.4.23     |
| symfony/http-kernel      | 7.4.21    | `>=7.4.0,<7.4.23`   | 7.4.23     |
| symfony/mime              | 7.4.19    | `>=7.4.0,<7.4.22`   | 7.4.22     |
| symfony/routing          | 7.4.21    | `>=7.4.0,<7.4.23`   | 7.4.23     |
| symfony/yaml             | 7.4.21    | `>=7.4.0,<7.4.23`   | 7.4.23     |

Eleven advisories because several packages carry more than one:
html-sanitizer 3, http-foundation 4, and one each for http-kernel, mime,
routing, yaml.

The three html-sanitizer ones matter most here, because that library
sanitises stored rich text in the Filament panel
(`filament/support v4.15.2 requires symfony/html-sanitizer ^7.0|^8.0`):

- `PKSA-n87g-t5cn-m1yq` — `allowLinkHosts()` / `allowMediaHosts()` bypass
  via URLs without a well-formed authority (an incomplete fix for
  CVE-2026-45066).
- `PKSA-wwnc-rwy3-v11m` — `srcset` / `imagesrcset` are not URL-sanitised.
- `PKSA-4z5q-y2w8-bwqq` — the meta-refresh attribute sanitiser matches only
  a narrow subset.

This repo already treats HTML sanitisation as a load-bearing boundary: the
post-content purifier profile was tightened in an earlier round to stop an
attacker-supplied `storage/` SafeIframe pattern. A sanitiser bypass is the
same class of finding, and it is reachable — stored article HTML is rendered
on the public site.

Same-family advisories on framework code we depend on directly:

- `symfony/http-foundation` — path rules enforced in front of PHP bypassed
  by appending the path; HEAD requests bypassing the `methods` option;
  `private_ranges` trusted-proxy shortcut; client-chosen host in generated
  URLs.
- `symfony/http-kernel` — inline fragments letting untrusted `Forwarded`
  headers set host and scheme.
- `symfony/routing` — host placeholders matching the start of the path.
- `symfony/mime` (medium) — email header injection via non-token
  characters in MIME names.
- `symfony/yaml` — exponential and quadratic parse times.

## 3. Composer fix feasibility (proven, nothing written)

```
$ composer update symfony/html-sanitizer symfony/http-foundation \
    symfony/http-kernel symfony/mime symfony/routing symfony/yaml \
    --with-dependencies --dry-run
  - Upgrading symfony/html-sanitizer (v7.4.20 => v7.4.23)
  - Upgrading symfony/http-foundation (v7.4.21 => v7.4.23)
  - Upgrading symfony/http-kernel (v7.4.21 => v7.4.23)
  - Upgrading symfony/routing (v7.4.21 => v7.4.23)
  - Upgrading symfony/yaml (v7.4.21 => v7.4.23)
  - Upgrading symfony/mime (v7.4.19 => v7.4.22)
```

Every projected version sits at or above its patched floor, so all 11
constraints clear — checked one by one against `affectedVersions`, not
inferred from the trailing "Found 11 advisories" line (composer prints
that from the still-installed tree after a dry run).

Patch-level moves within Symfony 7.4: no major, no API break, no
`composer.json` constraint change.

## 4. npm: 6 Dependabot alerts, all dev-only

| Sev    | Package           | Vulnerable        | Patched  | Weakness   |
|--------|-------------------|-------------------|----------|------------|
| high   | systeminformation | < 5.33.16         | 5.33.16  | CWE-78     |
| medium | systeminformation | < 5.33.13         | 5.33.13  | CWE-1321   |
| low    | systeminformation | < 5.33.14         | 5.33.14  | CWE-22/59  |
| medium | @hono/node-server | >=1.19.10,<2.1.3  | 2.1.3    | CWE-174    |
| medium | minimatch         | >=7.0.0,<11.0.1   | 11.0.1   | CWE-405    |
| low    | deepmerge         | >=4.2.0,<=4.3.1   | none     | CWE-1321   |

`npm audit` reports 15 records for these 6 advisories because it also counts
dependent nodes (`shadcn`, `ts-morph`, `@typescript-eslint/*`,
`eslint-config-next`, `@shadcn/registry`). Count root packages.

Where they come from — all transitive, all dev-only:

```
systeminformation@5.33.10 <- @dotenvx/dotenvx@1.75.1 <- shadcn@4.22.1
@hono/node-server@2.1.1   <- @modelcontextprotocol/sdk@1.32.1 <- shadcn
deepmerge@4.3.1           <- shadcn, @shadcn/registry
minimatch@10.2.6          <- @typescript-eslint/typescript-estree@8.70.0
                             @ts-morph/common@0.27.0 <- ts-morph <- shadcn
minimatch@3.1.5, @5.1.9   <- eslint, @redocly/openapi-core — outside the
                             affected range, which starts at 7.0.0
```

No runtime module imports any of them (`grep` over `src/` and `scripts/`
returns nothing) and none is in `dependencies`, so they are not in the
production bundle.

Reachability: `not reachable in traced flows`, for these reasons —

- systeminformation: `services()` on Windows / `networkStats()` on Linux,
  reached through the `dotenvx` CLI that `shadcn` shells out to. Nothing in
  this app calls `shadcn` at runtime.
- @hono/node-server: `serveStatic` double-decodes the path. The package
  exists only inside the MCP server that `shadcn mcp` starts, which this
  repo never starts and never configures with static middleware.
- minimatch: DoS via a hostile glob. The patterns here are repo-authored
  (eslint, ts-morph), not request-supplied.
- deepmerge: prototype poisoning of a returned object, reached by `shadcn`
  parsing registry JSON from a URL a developer typed.

"Not reachable" means an attacker who is not already running these CLIs on
a developer machine cannot trigger them. It does not mean safe.

## 5. npm fix feasibility (proven, nothing written)

```
$ npm update systeminformation @hono/node-server --dry-run
change systeminformation 5.33.10 => 5.33.19
change @hono/node-server 2.1.1 => 2.1.6
changed 2 packages in 2s
```

`@dotenvx/dotenvx` declares `systeminformation@^5.22.11` and
`@modelcontextprotocol/sdk` declares
`@hono/node-server@^1.19.9 || ^2.0.5`, so both land in range: no override,
no new constraint, no major bump. Clears 4 of 6.

Dependabot already has both moves queued as PR branches, each a lockfile-only
diff — prefer merging them over a local `npm update`, so the change is
reviewable and attributable:

- `dependabot/npm_and_yarn/frontend/hono/node-server-2.1.6` —
  @hono/node-server 2.1.1 to 2.1.6, four lines changed.
- `dependabot/npm_and_yarn/frontend/systeminformation-5.33.19` —
  systeminformation to 5.33.19, three lines changed.

The other two have no version-only fix:

- minimatch: patched only at 11.0.1, and every candidate parent still pins
  `^10` — `@typescript-eslint/typescript-estree@8.72.1` (latest) declares
  `^10.2.2`, `@ts-morph/common@0.29.0` (latest) declares `^10.0.1`. Forcing
  11 with a nested override pushes a major into the lint toolchain for a
  dev-only, medium, DoS-class advisory. Wait for upstream.
- deepmerge: no patched version exists. `shadcn@4.23.0` (latest) still
  declares `deepmerge@^4.3.1` and swaps the MCP SDK for
  `@modelcontextprotocol/server@^2.3.1`, so bumping it removes nothing and
  adds a node. Only removing `shadcn` from `devDependencies` deletes this
  node — and with it systeminformation, @hono/node-server, ts-morph and
  ts-morph's minimatch, i.e. five of six.

## 6. Neither gate reports what it claims

Frontend (`frontend.yml:71`):

```
npm audit --omit=dev --audit-level=high
$ found 0 vulnerabilities
$ echo $?
0
```

That is the same lockfile where `npm audit` finds one high. `--omit=dev`
excludes the entire tree these six live in, so the JS step cannot see the
class Dependabot is flagging. It is green on a red tree.

Backend (`backend.yml`, step 1 at the time of this audit) runs
`composer audit --no-interaction`, dev included, and correctly fails — which
is why the pipeline was stopped at step 1 for two days. The step has since
moved to the end of the job; see §8.

So `CONSTRAINTS.md`'s "0 Critical/High security findings via `npm audit`,
`composer audit`" is enforced at one width on the PHP side and a narrower
one on the JS side. Today the PHP half blocks everything and the JS half
blocks nothing.

Two secondary gaps:

- The 11 Composer advisories never became Dependabot alerts, and adding
  `.github/dependabot.yml` would not change that (see §8, T5): the
  dependency graph already ingests `backend/composer.lock`, but GitHub's
  advisory database does not carry these CVEs. They were invisible until
  the CI step went red.
- A blocking first step masks every later step. A red audit means Pint,
  PHPStan and PHPUnit never ran on `a434b3cd` or `fb7d55d9`.

## 7. What was executed

Decisions taken 2026-11-10: run T0 and T1, keep the frontend blocking gate at
`--omit=dev`, and add a non-blocking full-tree audit so dev advisories are
visible on every run.

### T0 — done

```
$ composer update symfony/html-sanitizer symfony/http-foundation \
    symfony/http-kernel symfony/mime symfony/routing symfony/yaml \
    --with-dependencies
  - Upgrading symfony/html-sanitizer (v7.4.20 => v7.4.23)
  - Upgrading symfony/http-foundation (v7.4.21 => v7.4.23)
  - Upgrading symfony/http-kernel (v7.4.21 => v7.4.23)
  - Upgrading symfony/routing (v7.4.21 => v7.4.23)
  - Upgrading symfony/yaml (v7.4.21 => v7.4.23)
  - Upgrading symfony/mime (v7.4.19 => v7.4.22)
```

`composer audit --no-interaction` now prints "No security vulnerability
advisories found" and exits 0. Backend gates run and pass locally:
`composer test` 1712 tests / 9455 assertions, `pint --test` passed,
`composer analyse` no errors.

### T1 — done (both Dependabot PRs merged, not re-applied by hand)

`#84` (`@hono/node-server` 2.1.1 to 2.1.6) and `#83` (`systeminformation`
5.33.10 to 5.33.19) were merged as-is, so the change stays attributable to
Dependabot rather than looking like a hand-written lockfile edit. Afterwards
`npm audit` reports 0 high: the tree went from 15 records
(1 high / 12 moderate / 2 low) to 13 (0 high / 11 moderate / 2 low).

### T2 — done, non-blocking variant

`frontend.yml` keeps `npm audit --omit=dev --audit-level=high` as the
blocking step and gains a following "Dependency audit (dev tree, advisory
only)" step that prints the full-tree counts and any high/critical entries
with whether a fix exists. It cannot fail the job, because the two remaining
advisories have no available fix. `CONSTRAINTS.md` now states which command
is blocking and which is advisory-only, instead of naming `npm audit` as if
one invocation covered both.

### What unblocking CI immediately caught

The API-drift step had not run since 2026-11-07, and it was failing.
`fb7d55d9` typed `integration_runs.status` and `import_runs.status` as
enums, so Scramble now exports them as string enums instead of bare
strings; the committed spec was never regenerated. Reproduced locally by
running the workflow's own commands (`migrate` + `composer scramble:export`
against a temp SQLite file), which produced 25 insertions / 3 deletions and
`git diff --exit-code` exit 1.

Fixed by regenerating: `backend/storage/api-specs/openapi.json`,
`frontend/openapi.json` and `frontend/src/lib/generated/api-schema.ts` via
`npm run sync:api-spec`, with `check:api-types` passing afterwards. The wire
shape is unchanged — both enums are string-backed, so a response still
carries `"status": "success"`.

The exporter's two warnings were inspected with `-v` before committing and
are both pre-existing and unrelated to the enums: `[VR002] Failed to
evaluate expression` on `PUT|PATCH api/v1/admin/gallery/{gallery_item}`
(`GalleryController@update`) and `[JR001] Cannot infer the resource model`
for `MediaFileStatsResource`. Re-exporting after the commit leaves
`git diff --exit-code` clean, so the committed spec is exactly what the
generator produces.

That is the cost of a masking first step: a green-looking backend had an
undetected contract drift sitting on `master`.

### The advisory step was itself able to fail the job

The first version of the non-blocking audit step guarded only the `npm`
invocation with `|| true`; if the report were empty or truncated,
`require()` inside `node -e` would throw and the step would exit non-zero,
failing the job it exists not to fail. It now size-checks the report and
carries `|| true` on the node command too, writes to `$RUNNER_TEMP` instead
of `/tmp`, and all three paths are exercised locally: valid report prints
the counts (0 critical / 0 high / 11 moderate / 2 low), empty report prints
a skip line, corrupt JSON is swallowed — each exits 0.

### CI state after the fixes

`a6c58253` — the run containing the Symfony bump, the regenerated spec and
this report: **backend success** (PHP 8.3 / mysql 23 steps, sqlite 24 steps)
and **frontend success**, including both audit steps, `check:api-types`,
Pint, PHPStan, PHPUnit and the drift check. First green backend run since
2026-11-07T16:18Z.

### Still open

T3 (minimatch, medium, no parent has moved to `^11`) and T4 (deepmerge, low,
no patched release) are accepted and documented above. T5 (a
`.github/dependabot.yml` so Composer advisories become alerts instead of only
a red CI step) is not done.

## 7b. First Dependabot wave, reviewed

The config landed in `28d70b68` and Dependabot opened five PRs within the
hour, with exactly the shapes the config asks for:

| PR | Shape | Contents |
|---|---|---|
| #93 | major, single | `laravel/tinker` 2.11.1 -> 3.0.2 |
| #92 | grouped minor+patch | 9 packages in `/backend` |
| #89-#91 | `github-actions` | `cache`, `setup-php`, `upload-artifact` |

#92 is **not mergeable as-is**. Checked in a throwaway worktree of that
branch, with its own `composer install`:

- `phpstan analyse` (Larastan 3.9.6 -> 3.14.0): **13 errors**. PRODUCT.md is
  explicit that "the Updater cannot be tested in CI/CD — deploy-pipeline
  testing is manual", and two of the findings sit in `ActivatePhase` /
  `RollbackPhase`. Editing the updater inside a lockfile refresh is out of the
  question for that reason alone. Most are new
  `alreadyNarrowedType` / `nullsafe.neverNull` / `unresolvableReturnType`
  findings, plus three stale baseline patterns (`ignore.unmatched`,
  `ignore.count`) that no longer fire. The findings must be **fixed in code**
  and those three patterns **deleted** — extending the baseline is suppression
  insertion under CONSTRAINTS.md, and CI's baseline ratchet rejects it. See
  "Tracked follow-up" for the file:line list.
- `phpunit`: **1 failure**,
  `OpenApiSpecShapeTest::search_schema_results_are_objects_not_strings` —
  Scramble 0.13.40 -> 0.13.53 now exports the search `results` schema as
  `string` instead of `object`. That is either a Scramble regression or a
  spec that was always wrong; either way the committed spec and the generated
  frontend types would change, so it needs a decision, not a rubber stamp.

Lesson for the next wave: grouping keeps the PR count down but hides two
independent gates going red inside one diff. Review each group by running
`composer analyse` and `composer test` in a worktree before merging, and keep
a grouped PR to one concern if it starts pulling toolchain majors.

### Why #92 will not be repaired in place

The 13 Larastan findings and the Scramble schema move are not noise to be
silenced; they are two migrations wearing a lockfile refresh. Measured on
that branch, `pint --test` passes (1.32.1), so the style gate is fine; the
other two are not:

- Larastan 3.14 adds rules that fire on real code: a redundant `in_array`
  guard in `app/Support/AdminRole.php:17`, an unreachable branch in
  `app/Support/Imports/ImportAudit.php:288` left behind by an earlier
  refactor, `nullsafe` on a non-nullable `ImportMapping`, and always-true
  guards in the updater's `ActivatePhase` / `RollbackPhase`. A guard the
  analyser proves dead is either deletable or hiding a real bug — that
  judgement belongs in a diff a reviewer reads, not in a bump.
- Scramble 0.13.53 no longer reads the array-shape docblock on
  `SearchController::__invoke`; it infers from the literal `[]` argument
  instead and exports `results.items` as `string` with `minItems: 0`. The
  contract test caught it, which is the system working.

So `.github/dependabot.yml` keeps `larastan/*`, `phpstan/*`, `laravel/pint`
and `dedoc/scramble` out of the grouped minor+patch PR — not ignored, so each
still arrives as its own PR, but never bundled with runtime updates.

Verified before shipping the rule: the remaining six runtime bumps
(`laravel/framework` 12.71.0, `laravel/sanctum` 4.3.3,
`sentry/sentry-laravel` 4.29.0, `laravel/boost` 2.10.4, `laravel/pail`
1.2.7, `nunomaduro/collision` 8.9.5) in a worktree, with the toolchain left
at Larastan 3.9.6 / Pint 1.29.1 / Scramble 0.13.40:

- `pint --test`: passed
- `phpstan analyse`: no errors
- `phpunit`: 1721 tests, 9482 assertions, all passing
- `composer scramble:export`: spec byte-identical, so no frontend type churn

### Tracked follow-up: the npm majors

Three npm majors fail their own CI and are waiting for migrations, not
merges:

- #95 `typescript` 5.9.3 -> 7.0.2 — a full major of type-checking changes.
- #97 `jsdom` 26.1.0 -> 31.0.0 — three majors of DOM emulation under the
  whole Vitest suite.
- #98 `eslint` 9.39.5 -> 10.14.0 — drops the eslintrc format and changes
  plugin resolution; `eslint-config-next` still targets 9.

Each needs its own PR where the failing tests are read, not a grouped bump.

### Rejected: ESLint 10 (#98) and TypeScript 7 (#95)

Both are blocked upstream, not by this repo's configuration.

ESLint 10 removed `SourceCode#getTokenOrCommentAfter`. `eslint-plugin-import`
2.32.0 — the latest release, pulled in by `eslint-config-next@16.4.5` — still
calls it, so `npm run lint` dies with a `TypeError` inside `import/order`.
Published peer ranges today:

| package | peer eslint | ESLint 10 |
|---|---|---|
| `eslint-config-next` 16.4.5 | `>=9.0.0` | yes |
| `eslint-plugin-import` 2.32.0 | `^2 … ^9` | no |
| `eslint-plugin-react` 7.37.5 | `^3 … ^9.7` | no |
| `eslint-plugin-jsx-a11y` 6.10.2 | `^3 … ^9` | no |
| `eslint-plugin-react-hooks` 7.1.1 | `… ^10.0.0` | yes |

TypeScript 7 does not even install: `openapi-typescript@7.13.0` (latest) still
declares `peerDependencies.typescript: ^5.x`, and `npm ci` aborts with
`ERESOLVE`. That package is a direct dependency backing `sync:api-spec` and
`check:api-types`, so it cannot be dropped, and `--legacy-peer-deps` would
install a combination its own tooling has never been tested against.

Both closed rather than left red. `eslint`, `eslint-*` and `typescript` are
excluded from the `npm-minor-patch` group, so the next release of each arrives
as its own PR and can be retested the day the ecosystem catches up.

### Merged: jsdom 31 (#97), verified without CI

`#97` merged as `e4f7eeaf`. Runners were still unavailable, so the whole CI
gate set was run against the merged tree in a fresh worktree instead:

| gate | result |
|---|---|
| `npm ci` (lockfile) | 826 packages, jsdom 31.0.0 |
| `tsc --noEmit` | exit 0 |
| `eslint .` | exit 0 |
| `vitest run` | 181 files / 1864 tests passed |
| `build:validation` | compiled, `.next/BUILD_ID` written |
| `check:api-types` | exit 0 |
| `check:isr-manifest` | exit 0 |
| `check:client-boundary` | exit 0 |
| `npm audit --omit=dev` | 0 vulnerabilities |

One product test changed: `wp-block-canvas.test.tsx` compared the whole inline
`style` string, so it pinned jsdom's serialization (`object-position: center`
becomes `center center` in 31). It now asserts the four declarations the
metadata produces, and passes on both jsdom 26.1.0 and 31.0.0.

The two post-merge runs still show `conclusion: failure` with `steps: 0`, which
is the billing block, not a regression.

### 2026-11-10 12:29Z: GitHub Actions stopped starting jobs

Every workflow run since `36d9fb1f` fails before the first step:

    The job was not started because recent account payments have failed or
    your spending limit needs to be increased.

The last run that actually executed was `0091cdb` (Backend CI, 11:42Z, green).
Jobs report `conclusion: failure` with an **empty** `steps` array, which looks
like a code failure in `gh run list` and is not one. Do not read those red
checks as regressions, and do not merge on them either.

Consequences:

- The three doc commits after `0091cdb` (`36d9fb1f`, `21f050e8`, `c01b7ee3`)
  are docs-only and were never CI-verified.
- PR #97 (jsdom 31) is locally verified but cannot get CI evidence until
  billing is restored: 181 files / 1864 tests, `tsc --noEmit`, `eslint .` and
  `build:validation` all clean on 31.0.0.
- Nothing about the action bumps in `release.yml` can be proven either, since
  the draft dispatch needs runners.

### The release pipeline is currently unrunnable, not merely unproven

`release.yml` last succeeded on 2026-10-05 (`a6960da`). On 2026-10-20,
`033ba164` ("enforce isolated artifact targets") removed the fallback that
derived `NEXT_PUBLIC_BACKEND_API_BASE_URL` from `PRODUCTION_API_URL` and made
`frontend/scripts/release-origins.mjs` fail closed on every build input:

    FRONTEND_URL
    CMS_FRONTEND_URL
    NEXT_PUBLIC_BACKEND_API_BASE_URL
    NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL

Provenance differs per key, and it matters: `NEXT_PUBLIC_BACKEND_API_BASE_URL`
has been referenced since `0c48bb45` (2026-07-14), but until `033ba164` it
always had a fallback — `vars.NEXT_PUBLIC_BACKEND_API_BASE_URL` when set,
otherwise `PRODUCTION_API_URL` with `/public` stripped (`a6960da`, lines
254-257). That is why the 2026-10-05 release went green: the variable did not
need to exist. The other three keys are new in `033ba164` itself.

So nothing was deleted; `033ba164` replaced a working derivation with four
explicit inputs and the repository never provisioned them. Only
`PRODUCTION_API_URL` and `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` exist as
variables today (neither is environment-scoped; `production-release` holds no
variables at all). Reverting the fallback is not the fix — the hardening is
deliberate. So every dispatch since 2026-10-20 aborts at
"Build frontend standalone" with `[browser-base] FAIL: FRONTEND_URL must be
explicitly configured as an HTTPS URL` — before a single bumped action in the
publish job runs.

Verified both directions by running the guard itself against the two
configurations (`readReleaseOrigins`, the same function the build calls):

- today's config (only `PRODUCTION_API_URL`) -> fails on `FRONTEND_URL`
- the four documented values -> passes, resolving to
  `api.admin.pn-tanahgrogot.go.id/api/v1`, `api.pn-tanahgrogot.go.id`,
  `admin.pn-tanahgrogot.go.id`, `pn-tanahgrogot.go.id`

The values are not invented: they are `frontend/.env.production.example`, and
they satisfy the guard's cross-checks (admin host must be `api.<cms host>`,
media origin must equal the public API origin and sit outside the CMS cookie
host family — note it is the bare API origin, not the `/storage` disk URL).
Scope them to the `production-release` environment rather than the repository:
the build job declares that environment, and no other workflow needs
production origins. Creating the four variables is the precondition for the
draft dispatch that would exercise checkout v7 / upload v7 / download v8 /
gh-release v3; until then the action bumps have no execution path at all.

Before pasting those four values, confirm the CMS API host is really live —
a green probe would not catch an unprovisioned host, because the guard checks
shape only and the preflight checks the *public* API health. Probed on
2026-11-10:

| Probe | Result |
|---|---|
| `GET api.admin.../admin/login` | 200, TLS verify 0 |
| `api.admin.../api/v1/auth/user` (Accept: json) | 401 `Unauthenticated.` |
| CORS on `api.admin.../api/v1/admin/posts` | ACAO = admin origin |
| `GET api.../api/v1/health` (preflight target) | 200 |
| `GET api.../api/v1/admin/posts` | 404 (admin API is not on the public host) |

So the origin-isolation topology is deployed: the nested admin API answers
with the JSON 401 a guest SPA expects, and admin routes are absent from the
public host. One trap for whoever repeats this: the same request with a
browser-style `Accept` returns an HTML 403, which looks like a broken host and
is not — negotiate JSON before drawing conclusions.

Also worth correcting in the workflow: `build`'s comment says the environment
"Requires manual approval for production releases", but
`production-release` has **no** protection rules — a dispatch starts
immediately. Either add the required-reviewer rule or drop the claim.

### Merged: the workflow action majors (#100-#102)

`actions/checkout` 4.2.2 -> 7.0.1, `actions/download-artifact` 4.3.0 -> 8.0.2
and `softprops/action-gh-release` 2.2.1 -> 3.0.4. Three and four majors deep,
so each was read rather than trusted:

- checkout: exercised by its own PR, because `backend.yml` and `frontend.yml`
  call it and those are the PR gates. All three checks passed on the bumped SHA.
- gh-release 3.0.0: release notes say the change is the action runtime moving
  Node 20 -> Node 24 plus a rebundle. No input, output or behaviour change.
- download-artifact 8.0.0: behaviour changed twice — it no longer unzips files
  whose `Content-Type` is not a zip, and a digest mismatch now fails the run
  instead of warning. Both are safe *here*: the publish job downloads by
  `name` (not by ID, whose output path moved in v5), `upload-artifact` 7 still
  zips by default because `archive: false` is opt-in, and the job already
  re-verifies with `sha256sum -c`, so a corrupt download fails either way —
  only earlier.

Static evidence for the release pipeline, which no PR runs: `actionlint` 1.7.12
on all four workflows reports no `uses:` or input errors before or after the
bumps. It reports 14 shellcheck style findings both before and after, so none
are new.

Still unexecuted: `release.yml` has not run since 2026-10-05, before
`upload-artifact` v7 landed. The first draft dispatch is the proof; the
`production-release` environment gates it with manual approval, which is the
only place it can be proved.

### Rejected: `@types/node` 26 (#106)

`@types/node` types one Node.js **major**, so the dependency that matters is the
runtime, not npm's latest. This repo pins Node 22 in three places: the CI matrix
(`frontend.yml`), the release workflow, and the cPanel Node.js app the frontend
ships to. Bumping the types to 26 would typecheck code against APIs Node 22 does
not have — the failure would appear in production, not in `tsc`.

Role swapped for evidence: the bump is *green*. In a worktree of current
`master` with `@types/node` 26.6.6 (and `undici-types` 8.9.0), `tsc --noEmit`,
`eslint .`, 1864 tests and `build:validation` all pass. Passing is exactly why
it is the wrong merge: a types-only bump cannot fail the gate that would catch
its only risk.

So `@types/node` now ignores major updates in `.github/dependabot.yml` and rides
along with the runtime. Minor and patch releases still arrive.

### Tracked follow-up: the Larastan migration (done)

Landed on the Dependabot branch for #105 together with the bump: every
finding below was fixed in code and **twelve** baseline entries were deleted,
none added. Gates on Larastan 3.14.0 + PHPStan 2.3.5: `phpstan` clean, `pint`
passed, `php artisan test` 1721 passed / 9482 assertions.

None of these was silenced by extending `phpstan-baseline.neon`; CONSTRAINTS.md
counts that as suppression insertion. Each was either a dead guard to delete
or a bug the analyser exposed.

Real findings:

- `app/Support/AdminRole.php:17` — `in_array($user->role, [...], true)`
  always true; the role union is already the narrower type.
- `app/Support/Imports/ImportAudit.php:288` — unreachable branch: line 281
  already returns on `! str_contains($path, '/wp-content/uploads/')`, so the
  repeat test at 288 makes the whole `&&` false.
- `app/Support/Imports/WordPress/WordPressPostImporter.php:133` — nullsafe
  `$mapping?->checksum` on a non-nullable `ImportMapping`.
- `app/Services/Visitors/VisitorStatsService.php:210,222,238` —
  `Collection::all()` "contains unresolvable type"; three near-identical
  `map(...)->all()` blocks want one typed helper.
- `packages/updater/src/V2/Phases/ActivatePhase.php:425` — `build_id !==
  null` after line 422 already handled the null case.
- `packages/updater/src/V2/Phases/RollbackPhase.php:232` — `in_array` guard
  always true after earlier narrowing. Confirm the guard is redundant rather
  than checking the wrong variable before deleting it.

Stale baseline patterns to delete (the rule no longer fires):

- `app/Http/Controllers/Api/V1/Admin/SettingController.php` — two patterns.
- `app/Services/Media/MediaFileService.php:446` — `ignore.count` expects 3
  occurrences, gets 1.
- `app/Support/Imports/WordPress/WordPressPostImporter.php` —
  `booleanAnd.alwaysFalse`.

### Scramble 0.13.53: rejected, with the full-spec evidence

The search schema was the symptom, not the whole story. Exporting the full
spec with only Scramble bumped on `master`, then diffing structurally with
descriptions ignored:

- **20 endpoints** change their response schema — `/admin/posts`,
  `/admin/users`, `/admin/media-files/bulk-download`, `/public/homepage`,
  `/public/rss`, `/public/search` and 14 more.
- **10 component schemas** change: `ApplicationResource`, `CollectionResource`,
  `GalleryItemResource`, `IntegrationRunResource`, `MediaFileResource`,
  `MenuResource`, `RssItemResource`, `SippScheduleResource`, `Survey`,
  `SurveyResource`.

Three of those changes contradict the code:

- `CollectionResource.id`: `integer` becomes `string`, but the column is
  `$table->id()`.
- `CollectionResource.creator`: `anyOf[UserResource, null]` collapses to a bare
  `$ref`, but `whenLoaded()` may be absent.
- `MediaFileResource.alt_text`: `[string, null]` becomes `string`, but the
  column is `->nullable()`.

So it is an inference regression, not a schema correction. `PR #104` is
closed; the lockfile stays on 0.13.40. `OpenApiSpecShapeTest` only guards a
few endpoints, which is precisely why the full-spec diff was needed — a
targeted test would have passed while the generated frontend types went wrong.

The search endpoint itself is still worth fixing on its own merits: 0.13.53
reads the literal `[]` from the blank-term early return instead of the
array-shape docblock. Returning the array with an explicit `@return` shape —
the pattern `GalleryController` already uses — restores the object schema
exactly as `master` has it and drops the spurious empty-array branch
(`OpenApiSpecShapeTest` 6/6, search tests 7/7). That change waits until the
generator is trustworthy.

## 8. Plan

Ordered by risk removed per unit of change. RED-first: each step names the
check that fails before it passes.

### T0 — bump the six Symfony packages (unblocks the backend pipeline)

RED: `composer audit --no-interaction` exits 1 with 11 advisories, and
`gh run list --workflow=backend.yml` shows every run since 2026-11-07
failing at "Composer audit".

GREEN:

```
cd backend
composer update symfony/html-sanitizer symfony/http-foundation \
  symfony/http-kernel symfony/mime symfony/routing symfony/yaml \
  --with-dependencies
composer audit --no-interaction   # exit 0
composer test                     # 1712 tests, and now actually exercised
```

Then push and confirm the backend workflow reaches PHPUnit instead of
dying at step 1. This one step also retroactively verifies `fb7d55d9`,
which CI has never run.

Risk: patch-level Symfony moves; the sanitiser, http-foundation and mime
packages touch request/response and email paths, so `composer test` is the
gate, not a formality.

### T1 — merge the two Dependabot PRs (clears 4 of 6 npm)

RED: `npm ls systeminformation @hono/node-server` reports 5.33.10 / 2.1.1
while both are listed as affected.

GREEN: merge `dependabot/npm_and_yarn/frontend/hono/node-server-2.1.6` and
`dependabot/npm_and_yarn/frontend/systeminformation-5.33.19`; `npm audit`
loses those four entries; `npm test` and `npm run build:validation`
unchanged (dev-only, but the build proves it).

### T2 — decide the frontend gate width

RED: `npm audit --omit=dev --audit-level=high` exits 0 while
`npm audit --audit-level=high` exits non-zero.

GREEN, one of:

- widen to `npm audit --audit-level=high`, accepting that dev advisories
  now block CI — only after T1 and the written dispositions in T3/T4; or
- keep the blocking step as-is and add a non-blocking `npm audit --json`
  job so dev advisories appear on the run instead of only in Dependabot.

Either way `CONSTRAINTS.md` must be edited to say what CI actually
enforces, because today it promises more than the workflow does.

### T3 — minimatch (medium, no upstream path)

Disposition: accepted. Dev-only, DoS via repo-authored globs, no parent has
moved to `^11` yet (`@typescript-eslint/typescript-estree@8.72.1`,
`@ts-morph/common@0.29.0`). Record it beside the T2 gate change so the
exception is explicit rather than invisible. Revisit when either parent
bumps.

### T4 — deepmerge (low, no patch exists)

**Decision 2026-11-10: keep `shadcn`.** Option 1 below is not available:
`shadcn` is not a CLI-only dev dependency. `src/app/globals.css:3` imports
`shadcn/tailwind.css`, a 637-line `@theme inline` block of keyframes and
tokens, so removing the package fails the build:

```
Module not found: Can't resolve 'shadcn/tailwind.css'
  in '/Users/macbook/Developer/php/web-cms/frontend/src/app'
```

Measured, in a copy of `package.json` + `package-lock.json`: dropping it
prunes 219 packages and takes the tree from 12 audit records to 7 — five
records, but only one advisory (`deepmerge`, low). The other four are extra
paths to the same `minimatch` (medium), which survives through
`@typescript-eslint/typescript-estree` (pins `^10.2.2`) no matter what. So
the trade buys one low advisory for a broken stylesheet.

Disposition: low, dev-only, and reachable only if a developer points the
registry at a hostile URL and pastes the result. Accepted.

Do not bump `shadcn` hoping to fix it: 4.23.0 still depends on
`deepmerge@^4.3.1`.

### T5 — dependabot.yml (version updates, not alerts) — **done**

Correction to an earlier framing: `dependabot.yml` configures *version
update* PRs. It does not create security alerts — those come from GitHub's
advisory database matching an ingested manifest. Two checks settle what is
actually missing here:

```
$ gh api repos/kwanter/web-cms/dependency-graph/sbom \
    --jq '[.sbom.packages[].externalRefs[].referenceLocator]
          | map(select(test("pkg:composer"))) | length'
168
```

`backend/composer.lock` *is* ingested — 168 Composer packages are in the
dependency graph. What is missing is the advisory data:

```
$ gh api advisories?cve_id=CVE-2026-118517 --jq length
0
```

GitHub's advisory DB knows 5 advisories for `symfony/html-sanitizer` but not
these specific CVEs, so nothing could have raised an alert regardless of
ingestion. Adding `dependabot.yml` would start version-update PRs for the
Composer and npm manifests; it cannot manufacture alerts for advisories the
database lacks.

The recurrence prevention that actually works is the blocking
`composer audit` step, which fails on the Packagist advisory feed that
updates independently of GitHub.

`.github/dependabot.yml` was added on 2026-11-10 anyway, for a different
reason: the audit gate only speaks after a release ships, whereas version
updates move the lockfile first. Three ecosystems, weekly for `composer`
and `npm`, monthly for the workflows, minor and patch grouped (one PR per
package is what makes people stop reading Dependabot), majors left alone so
each gets a real review, and Symfony patch bumps grouped on their own
because those are the ones that clear advisories.

Step ordering, described above as the fix to make a red audit actionable,
shipped in `6710392c`: the audit now runs
**after** the API-drift check, with `if: always()` and its original
`continue-on-error: ${{ github.event_name == 'pull_request' }}` expression
untouched.

The first attempt added a `Summary` gate driven by
`steps.composer-audit.outcome`. That was removed: with the audit placed
last-but-one, nothing follows it except `Summary`, which already runs
`if: always()`, so a failing audit masks nothing and the job goes red on the
failing step itself. Keeping the original expression instead of a hardcoded
`continue-on-error: true` also avoids a green-with-warning audit step on
`master` and keeps the `pull_request` carve-out as the one place that
decides blocking versus advisory.

Semantics are therefore unchanged — blocking on `push` and on the release
pipeline, advisory on `pull_request` because a Dependabot security PR fixes
one advisory at a time — with the masking gone.

Proven in real GitHub Actions rather than assumed: a throwaway branch
carried a three-job probe (deleted afterwards, run 42725979076):

- `gate-last` — earlier gate passes, blocking gate fails: the gate step
  failed, **Summary still ran**, job red.
- `early-gate-fails` — early gate fails, later step carries `if: always()`:
  the later step **still ran**, Summary ran, job red.
- `pr-carve-out` — `continue-on-error: true`: step annotated, **job green**.

The middle case is the anti-masking property itself: a failing gate does not
stop the steps after it when they carry `if: always()`.

### Gate independence, both workflows

The same masking applied to every other gate: a failing Pint skipped PHPStan,
PHPUnit and the drift check, and on the frontend a failing ESLint skipped
`tsc`, the API-types check and the tests. Every gate after the prerequisite
chain now carries `if: ${{ !cancelled() }}` — backend: Gitleaks, Pint,
PHPStan, the ratchet, the signer self-test, ops scripts, the artisan cache,
PHPUnit, updater coverage, the drift check and the audit; frontend: both
audits, ESLint, `tsc`, the API-types check, Vitest, the build, the ISR
manifest and the client-boundary check.

`!cancelled()` rather than `always()` because `concurrency.cancel-in-progress`
is on: cancellation is routine here, and a cancelled run should not start
running gates.

Proven with a throwaway probe (run 42730623728, branch deleted): with a
failing first gate, both following gates ran and the job went red. The
happy path is covered by the real pipeline runs above, where every gate
reports success.

Accepted tradeoff, visible in the same probe: if the *prerequisite* chain
fails (`Install dependencies`), the gates still run and fail on missing
vendor. They fail fast, and the first red step at the top of the log names
the root cause. Gating them on a prep-step outcome was rejected — it
reintroduces per-step condition machinery to suppress a few seconds of
noise.

## 9. Evidence

- `git diff --stat a434b3cd HEAD -- frontend/package-lock.json
  backend/composer.lock` — empty; no lockfile change in this session.
- `gh api repos/kwanter/web-cms/dependabot/alerts?state=open` — 6 alerts,
  manifest paths all `frontend/package-lock.json`; no `dependabot.yml`.
- `composer audit --no-interaction` / `--format=json` — 11 advisories,
  6 packages, exit 1; `dev_requirement` false for all six in
  `vendor/composer/installed.json`.
- `gh run list --workflow=backend.yml` — 4 consecutive failures, all at
  "Composer audit"; last success `8003429b` at 2026-11-07T16:18Z.
- `composer update ... --dry-run` — the six patch moves.
- `npm audit --json` — 15 records, 1 high / 12 moderate / 2 low.
- `npm ls systeminformation minimatch @hono/node-server deepmerge` — the
  parent chains.
- `npm update ... --dry-run` — the two npm version moves.
- `npm audit --omit=dev --audit-level=high` — `found 0 vulnerabilities`,
  exit 0.
- `npm view` for the latest `@typescript-eslint/typescript-estree`,
  `@ts-morph/common` and `shadcn@4.23.0` — parents still pin the affected
  ranges.
