# Security Remediation — 2026-11-20 Audit Findings

Source audit: `~/security-audit-skill/web-cms/run-5/` (`REPORT.md`, `findings.json`).
Pull request: #113.
Branch: `feature/security-remediation-2026-11-20`.
Plan: `plan-security-remediation-2026-11-20.md`.

## Outcome

| Fingerprint | Severity | Status | Commit |
|---|---|---|---|
| `vcs.secret-material.tracked-sql-dump` | High | Dump untracked, filename+content gate added (hook and CI). History purge and rotation pending operator approval. | `21737de4` |
| `frontend.nextjs.16.4.3-advisory-bundle` | Low | Fixed: next 16.4.6, `npm audit --omit=dev` reports zero. | `a8fac4cb` |
| `ops.storage.htaccess-enforcement` | Needs validation | Fixed differently than the runbook said: handler denial, not a blanket deny, packaged for both layouts. | `fe3b13b4` |
| `cms.purifier.iframe-localhost-production` | Info | Fixed: loopback sources only in local/testing; production keeps providers and the APP_URL host. | `e0b875b0` |
| `api.legacy-signature.unbound-query-and-replay` | Low | Fixed: canonical query binding with `off`/`dual`/`on` rollout; unknown values fail closed. | `3d0eea67` |
| `storage.pdf.unauthenticated-corpus-scan` | Low | Fixed: indexed `post_pdf_references`, published scope at read time, transactional writes. | `9b11b2ce`, `e88f69df`, `1d135882` |
| `frontend.csp.unsafe-inline-script-src` | Info | Deferred to ADR-004 nonce CSP plan. | - |

## Corrections found during remediation

1. **Storage deny rule was wrong.** `ops/CPANEL_DEPLOYMENT.md` instructed `Require all denied` on `public_html/storage`, but `PUBLIC_DISK_ROOT` points there. That entry would have 403'd every image and PDF. Replaced with `Options -Indexes -ExecCGI`, handler removal and a `FilesMatch` deny for script extensions, packaged for both layouts. The template also records the `ProxyPassMatch` limitation that no `.htaccess` can cover.
2. **PDF access had to keep the edit-time anchor check.** `MediaFileController::resolvePdf` validates an unsaved body against the same anchor rules, so `contentReferencesPath` remains as a thin delegate to the shared indexer.
3. **Raw-DB tests bypass model events.** Two `PdfDeliveryTest` cases mutate `posts` through the query builder to dodge the purifier; they now rebuild the index explicitly before asserting the access decision. Query-builder writes anywhere else leave a stale index; `php artisan media:index-pdf-references` is the recovery command.

## Review findings applied

Independent `reviewer` pass over the branch raised five actionable items; all are fixed in `1d135882`:

- staged secret scan read the worktree instead of the index, so a staged-then-cleaned file escaped it. Now uses `git grep --cached` in staged mode, proven with a probe.
- an unknown `API_LEGACY_QUERY_BINDING` value silently degraded to `dual`. Now fails closed with a 500 and a covered test.
- PDF reference delete+insert ran outside a transaction, so concurrent saves could trip the unique index. Now transactional.
- the bcrypt pattern missed `$2a$`/`$2b$`; dump-name matching missed `.sql.gz`/`.sql.bak`.
- the test oracle re-sorted raw `k=v` strings; it now reuses the production canonicalizer. The stale "legacy ignores query" comment was corrected.

The OpenCodeReview plugin run timed out at 25 minutes with no output; it is recorded as not executed, not as clean.

## Verification

Run on the branch tip (`1d135882` plus docs), worktree clean for touched files:

| Command | Result |
|---|---|
| `cd backend && composer test` | 1736 passed (9516 assertions) |
| `./vendor/bin/pint --test` | passed |
| `./vendor/bin/phpstan analyse --memory-limit=2G` | no errors (the default 128M limit crashes before analysis; pre-existing host limit) |
| `cd frontend && npm run typecheck` | passed |
| `npm run lint` | passed |
| `npm run test` | 181 files, 1864 tests passed |
| `npm run check:client-boundary` | OK, 168 files |
| `npm run check:isr-manifest` | OK |
| `CI=1 CI_ALLOW_EMPTY_CMS_PRERENDER=1 npm run build:validation` | passed |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `composer audit --no-dev` | clean |
| `bash ops/scripts/check-tracked-secrets.sh` | clean; self-test passes; staged-index probe fails as intended |

Independent review: `reviewer` subagent, findings in "Review findings applied" above. OpenCodeReview plugin: timed out, not run.

Packaging was not exercised end to end locally: `cpanel-package.sh` fails closed without a release build receipt (`frontend/.next/browser-artifact.json`), which needs release secrets. Task 4 is covered by the static packaging test plus `bash -n`; the release workflow will produce the real package.

## Operational steps still required

1. Execute `ops/SECURITY-ROTATION-2026-11-20.md`: rotate Google and SIPP keys, reset both admin passwords, revoke the `office-sync` token, fill the evidence table.
2. `API_LEGACY_QUERY_BINDING` rollout: deploy `dual` (default), restart Node, watch 401s, then set `on`. Rolling back to `off` needs a pre-binding frontend release.
3. Run `php artisan media:index-pdf-references` once after deploy (the migration creates the table; existing posts need the backfill).
4. History purge (plan Task 9) with a mirror backup and explicit approval, then force-push and re-clone everywhere.

## Residual risk

- Identical-request replay inside the legacy 300 s window remains for GET and for the visitor beacon. Query binding removes cross-resource reuse; nonce storage is a protocol bump and stays out of scope.
- The exposed Google and SIPP keys remain live until the rotation runbook is executed. Treat them as compromised now.
- The dump is still in git history until the operator-approved purge (Task 9). Every existing clone keeps it.
- Nonce CSP (ADR-004) is unchanged; both sanitizer layers still hold.
