# Plan: CI Resilience — Release-Build Retry + Audit-Gate Tuning

Date: 2026-09-04 (rev 2) · Status: Tasks 1–2 IMPLEMENTED 2026-09-04 (this commit set); Task 3 operator decision, Task 4 conditional on next release outcome · Full acceptance: first release run after merge ships without a manual rerun · Evidence base: CI scan 2026-08-01 → 2026-09-04

## Objective

1. A production flake during prerender no longer fails a release on first attempt — the pipeline
   retries the frontend build itself and ships without a manual rerun. Baseline: **3 of the last
   4 releases** (v1.6.0, v1.6.2, v1.8.0) failed attempt 1 on this flake and shipped only after a
   manual rerun. The fourth (v1.6.1) failed on a missing signing secret — a one-off whose rerun
   succeeded because the secret was added between attempts, **not** because of retry; it is not
   evidence retry fixes everything, and it is already fixed.
2. Dependabot security-update PRs stop being permanently red during an advisory window, while
   `composer audit` stays blocking on master pushes and on the release pipeline.

Non-goal: no application code changes, no test-suite changes (scan found zero failing/flaky
PHPUnit or vitest tests), no change to the fail-closed release policy (build must reach a live
backend or fail), no change to the transport retry contract.

## Findings (evidence)

| Run | Failure | Root cause |
|-----|---------|-----------|
| v1.6.0 (31446048411) a1 | prerender `/artikel` | signed `GET /posts` → **403 from prod hosting** (not Laravel: `ValidateApiSignature.php:53` returns 401; no 403 paths on public routes) |
| v1.6.1 (31659760143) a1 | "Sign artifact digest" | `UPDATER_SIGNING_PRIVATE_KEY` missing — one-off, fixed by adding the secret, not by retry |
| v1.6.2 (31663066295) a1 | prerender `/aplikasi` | signed `GET /applications` → **403 from prod hosting** |
| v1.8.0 (33768451444) a1 | prerender `/liputan` | signed `GET /chrome` timed out with 745ms of the 12s budget left (`cms-transport.ts:74`) → backend stall/cold response |

Inference: the ~57-prerender fetch burst from GitHub-runner IPs trips cPanel/LiteSpeed
ModSecurity or a rate limiter; failure is probabilistic (all three flake reruns succeeded). The
transport correctly does not retry 403 (`cms-transport.ts:772` contract), so one bad response
kills the release.

| Run | Failure | Root cause |
|-----|---------|-----------|
| 33567821189 (commonmark PR), 33659619230 (livewire PR), 33767367783 (master) | `composer audit` exit 1 | 8 advisories across 3 packages; each dependabot PR fixes only 1 of 3, so every partial-fix PR is red until the last merge |
| 32328250365 (ponytail PR, Aug 20) | Gitleaks step | GitHub release-download 5xx while fetching the gitleaks binary — infra, passed on next push |

One-offs already resolved, out of scope: release `startup_failure` (perm grant, d55eac8), Aug 21/25
phpstan failures (fixed by follow-up commits), gitleaks infra blip.

## Considered and rejected

- **Retry 403 inside `cms-transport.ts`** — rejected. The retry contract there is shared with
  runtime ISR revalidation: a genuine WAF block or signature misconfiguration must fail fast, not
  loop. Runtime revalidation traffic also originates from the cPanel server itself, not
  GitHub-runner IPs, so runtime doesn't have this problem. CI-specific flake gets a CI-specific
  remedy.
- **Prerender against a locally-booted seeded backend** — rejected for now. Changes what content
  ships in the static snapshot and collides with the fail-closed release policy (AGENTS.md: CI
  never sets `CI_ALLOW_EMPTY_CMS_PRERENDER=1` in release builds). Revisit only if retry proves
  insufficient.
- **`nick-fields/retry` action** — rejected; repo pins actions by SHA and a shell loop needs no
  new dependency.

## Affected files

| File | Change | Anchor (step name, then line ref) |
|------|--------|-----------------------------------|
| `.github/workflows/release.yml` | Wrap "Build frontend standalone" run block in retry loop; fold ledger reset into the loop; delete standalone "Reset build ledger" step | "Reset build ledger" (~228–230), "Build frontend standalone" (~232–250) |
| `.github/workflows/backend.yml` | `continue-on-error` on `Composer audit` step, PR events only | "Composer audit" (~112–113) |

Two separate commits — unrelated concerns. No other files. No DB, no app code, no secrets.

## Tasks

### Task 1 — Retry loop for the release frontend build (Type C — direct edit)

In `release.yml`, delete the "Reset build ledger" step and replace the "Build frontend
standalone" run block with:

```bash
set -euo pipefail
for ATTEMPT in 1 2 3; do
  echo "::group::Frontend build attempt ${ATTEMPT}/3"
  rm -rf .next
  node scripts/build-ledger.mjs --reset
  if bun run build; then
    echo "::endgroup::"
    exit 0
  fi
  echo "::endgroup::"
  if [ "$ATTEMPT" -lt 3 ]; then
    echo "::warning::Frontend build attempt ${ATTEMPT} failed (likely prod prerender flake); retrying."
    sleep 45
  fi
done
echo "::error::Frontend build failed 3 attempts."
exit 1
```

Design notes:
- Env block of the step (secrets, URLs, budget vars) is untouched — only the `run:` block and the
  deleted ledger step change.
- Worst-case added wall time: 3 × (~2–3 min build) + 2 × 45s ≈ +6–9 min. Job timeout is 360 min;
  no risk. A deterministic breakage still fails closed, just slower.
- `::warning` per failed attempt lets the log distinguish flake (attempt 2/3 green) from breakage
  (all red).
- "Check build budget status" and everything after remain untouched and still gate the release.
- Note for reviewers: the release build job deliberately sets `COMPOSER_NO_AUDIT: 1` — audit
  ownership lives in the reused `backend.yml` test jobs, not here. Do not "fix" that.

**Acceptance**: step fails only after 3 attempts; each attempt starts from a clean `.next` and a
reset ledger; warning annotations on failures; YAML valid; `actionlint` clean.

### Task 2 — Composer audit: advisory on PRs, blocking elsewhere (Type C — direct edit)

In `backend.yml`, the "Composer audit" step becomes:

```yaml
- name: Composer audit
  continue-on-error: ${{ github.event_name == 'pull_request' }}
  run: composer audit --no-interaction
```

Rationale:
- `release.yml:53` reuses `backend.yml`; a reusable workflow sees the caller's `github.event_name`
  — `push` for tag releases. Release-day audit stays **blocking** (it correctly caught the 1.8.0
  version-bump run today).
- Dependabot security-update PRs (composer security PRs cannot be grouped) stop being red while
  advisories span multiple packages; PHPUnit/Pint/PHPStan in the same workflow still gate the
  actual change.
- Accepted trade-off: a PR that *introduces* a vulnerable dep merges green; the next master push
  fails audit (blocking) until fixed — the same gate that caught today's version-bump failure.

**Acceptance**: on `pull_request` the audit step may fail without failing the job (annotation
visible); on master push and release reuse it still fails the job.

### Task 3 — OPTIONAL, operator decision: dependabot version-update grouping

Add `.github/dependabot.yml` with composer ecosystem + `groups.dependencies.patterns: ["*"]` to
batch routine version updates into single audit-green PRs. Cost: weekly PR noise (today only
security updates open PRs — repo-level "Dependabot security updates" setting, no config file).
Deferred unless PR noise is a problem; Task 2 alone resolves the red-PR issue.

### Task 4 — Conditional follow-up (only if a release still fails attempt 1 after Task 1)

Extend "Production API preflight" (`release.yml:148`) to warm endpoints prerender hits first
(`/chrome`, `/posts` first page). Unsigned warmups get 401 from Laravel but still traverse the
hosting WAF, which may pre-empt the 403 rule. Signing warmups in bash is not worth the
complexity. Implement only on evidence.

## Verification steps

1. **Static**: `actionlint` (installed at `/opt/homebrew/bin/actionlint`) on both workflow files;
   `python3 -c "import yaml; [yaml.safe_load(open(f'.github/workflows/{n}.yml')) for n in ('release','backend')]"`.
2. **Task 1 loop mechanics**: scratch dir, stub command failing twice then succeeding → exit 0
   after 3 groups, 2 warnings; stub failing always → exit 1. Then run the loop body once with the
   real release command shape locally: `CI=true CI_ALLOW_EMPTY_CMS_PRERENDER=1 bun run build`
   from `frontend/` (the exact documented local-build form, `api-config.ts:286` — same Turbopack
   `next build` the release runs; note `bun run build:validation` is `--webpack` and is NOT the
   release path, don't use it for this check).
3. **Task 2**: `composer audit` locally on master passes (post-e880660) — blocking path clean.
   PR-path behavior verifies on the next PR event.
4. **First real release after merge**: confirm no manual rerun; inspect attempt annotations if
   one occurred.
5. No test suites affected; still run `composer test` / `bun run test` before pushing per repo
   convention.

## Rollback

Single `git revert` per commit. No state, no data, no migrations. Task 2 can be reverted alone
(`backend.yml`) if the trade-off proves wrong, keeping the retry loop.

## Out of scope / not needed

- Test-suite flake remediation: none found in the scan window.
- `UPDATER_SIGNING_PRIVATE_KEY` (v1.6.1): already fixed via repo secret.
- Release `startup_failure` perm grant: fixed in d55eac8.
- Gitleaks infra blip (Aug 20): transient, self-resolved.
