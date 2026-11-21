# Security Remediation — 2026-11-20 Audit Findings

Source audit: `~/security-audit-skill/web-cms/run-5/` (`REPORT.md`, `findings.json`).
Pull request: #113.
Branch: `feature/security-remediation-2026-11-20`.
Plan: `plan-security-remediation-2026-11-20.md`.

## Outcome

| Fingerprint | Severity | Status | Commit |
|---|---|---|---|
| `vcs.secret-material.tracked-sql-dump` | High | Dump untracked, filename+content gate added (hook and CI). History purge and rotation pending operator approval. | PR #113 |
| `frontend.nextjs.16.4.3-advisory-bundle` | Low | Fixed: next 16.4.6, `npm audit --omit=dev` reports zero. | PR #113 |
| `ops.storage.htaccess-enforcement` | Needs validation | Fixed differently than the runbook said: handler denial, not a blanket deny, packaged for both layouts. | PR #113 |
| `cms.purifier.iframe-localhost-production` | Info | Fixed: loopback sources only in local/testing; production keeps providers and the APP_URL host. | PR #113 |
| `api.legacy-signature.unbound-query-and-replay` | Low | Fixed: canonical query binding with `off`/`dual`/`on` rollout; unknown values fail closed. | PR #113 |
| `storage.pdf.unauthenticated-corpus-scan` | Low | Fixed: indexed `post_pdf_references`, published scope at read time, transactional writes. | PR #113 |
| `frontend.csp.unsafe-inline-script-src` | Info | Deferred to ADR-004 nonce CSP plan. | - |

## Corrections found during remediation

1. **Storage deny rule was wrong.** `ops/CPANEL_DEPLOYMENT.md` instructed `Require all denied` on `public_html/storage`, but `PUBLIC_DISK_ROOT` points there. That entry would have 403'd every image and PDF. Replaced with `Options -Indexes -ExecCGI`, handler removal and a `FilesMatch` deny for script extensions, packaged for both layouts. The template also records the `ProxyPassMatch` limitation that no `.htaccess` can cover.
2. **PDF access had to keep the edit-time anchor check.** `MediaFileController::resolvePdf` validates an unsaved body against the same anchor rules, so `contentReferencesPath` remains as a thin delegate to the shared indexer.
3. **Raw-DB tests bypass model events.** Two `PdfDeliveryTest` cases mutate `posts` through the query builder to dodge the purifier; they now rebuild the index explicitly before asserting the access decision. Query-builder writes anywhere else leave a stale index; `php artisan media:index-pdf-references` is the recovery command.

## Review findings applied

Independent `reviewer` pass over the branch raised five actionable items; all are fixed in the review-fix commit on PR #113:

- staged secret scan read the worktree instead of the index, so a staged-then-cleaned file escaped it. Now uses `git grep --cached` in staged mode, proven with a probe.
- an unknown `API_LEGACY_QUERY_BINDING` value silently degraded to `dual`. Now fails closed with a 500 and a covered test.
- PDF reference delete+insert ran outside a transaction, so concurrent saves could trip the unique index. Now transactional.
- the bcrypt pattern missed `$2a$`/`$2b$`; dump-name matching missed `.sql.gz`/`.sql.bak`.
- the test oracle re-sorted raw `k=v` strings; it now reuses the production canonicalizer. The stale "legacy ignores query" comment was corrected.

The OpenCodeReview plugin run timed out at 25 minutes with no output; it is recorded as not executed, not as clean.

## Verification

Run on the rebased branch tip after a clean `composer install` and `npm ci`:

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

## Deployment (cPanel, no terminal)

The PDF backfill ships as a data migration (`2026_11_20_000002_backfill_post_pdf_references.php`), not a command, because cPanel has no terminal. Whatever applies migrations also builds the index:

1. Publish the release: the release workflow builds the package, signs it, and records the browser-artifact receipt. It cannot run until GitHub Actions billing is restored; packaging locally also fails closed without a production build receipt.
2. Install the package: in-app updater (Filament `/admin` → CutoverControl) on a host already running v1.22.x, or File Manager upload plus `ops/bootstrap/migrate.php` for a host without terminal.
3. `migrate.php` runs `migrate --force` in-process, which executes both the table creation and the backfill. Delete the runner after success, then restart the Node.js app from the cPanel UI.
4. Verify: `GET /api/v1/health` returns ok, a known `/storage/attachments/*.pdf` returns 200, CMS login works, and `post_pdf_references` has rows.

This repository checkout cannot deploy itself: it has no cPanel credentials, and the frontend release build requires the production shared secrets and split-origin values.

### Built artifact (local, 2026-11-20)

- `web-cms-1.22.6.tar.gz` (75M) and `.zip` (85M) at the repo root, `VERSION` 1.22.6, split-domain layout.
- Built with the release workflow inputs: `FRONTEND_URL=https://pn-tanahgrogot.go.id`, `CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id`, `NEXT_PUBLIC_BACKEND_API_BASE_URL=https://api.admin.pn-tanahgrogot.go.id/api/v1`, `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL=https://api.pn-tanahgrogot.go.id`, `BACKEND_API_KEY_ID=build-v1`, `SESSION_COOKIE=web-cms-admin-session`.
- `sha256` of the tarball: `d6e5253605117701775b8d48f59d5f2a1cff6de31cb64903d8adfc749b229411` (rebuilt on final master `0c07a30b` after merging Dependabot PRs #108, #109, #110, #112, #114, #118).
- **Unsigned.** No release signing key exists locally, so the in-app updater will reject it by design. Install manually, or sign it with `UPDATER_SIGNING_PRIVATE_KEY` before using CutoverControl.
- Contents verified: `VERSION`, `manifest.json`, both PDF migrations, `backend/public/storage/.htaccess`.

## Deployed 2026-11-21

Split ZIPs built from `38274d8d` (frontend) and `6691c64` (backend, includes the legacy-schema FK fix), uploaded over UAPI, extracted with a token-gated PharData one-shot, then removed.

| Item | Result |
|---|---|
| Backend root | `public_html/web-cms/backend`, 15,799 files extracted |
| Frontend roots | `api.pn-tanahgrogot.go.id`, `new.pn-tanahgrogot.go.id`, `web-cms/frontend`, all `pna0IlN_sxA3J6aHLA-ZC` |
| Migrations | `2026_11_20_000001`, `2026_11_20_000002` DONE; config/route/view/event cleared |
| Backfill | 43 posts, 20 `post_pdf_references` rows |
| Restart | `ops-restart-app.php`, 4 workers signalled |
| Live build proof | served `/cms/login` references `page-147586b1fe54cf2c.js` (200); old `_buildManifest.js` 404 |
| API | `/api/v1/health` 200; admin route probe 403 on the CMS host |
| PDF | referenced sample 200 (5.6 MB, 4.3 MB); unreferenced 404 |
| Cleanup | extractor 404, both staged ZIPs removed |

Artifacts kept in `dist/`:

- `web-cms-backend-cpanel-20261121-6691c64.zip` sha256 `53bd5ad3ffb871ae5b4e882baa26bd4d74e8d1f080c88272ba50b1b29a0131c2`
- `web-cms-frontend-cpanel-20261121-38274d8d.zip` sha256 `623f40dddb83f8182d1b7cf3fc73328d233bcf9c3d0b8f2702109e773d9e2f5d`

No release signing key on this workstation, so this was a manual install, not an updater cutover.

### Legacy signature flipped to bound-only

On 2026-11-21 the production `backend/.env` gained `API_LEGACY_QUERY_BINDING=on` (backup `.env.bak-20261121-2244`, byte delta 29, no config cache present so it took effect immediately).

Verified against `https://api.pn-tanahgrogot.go.id`:

| Request | Result |
|---|---|
| bound `GET /api/v1/public/navigation` | 200 |
| unbound signature, same path | 401 `Invalid signature` |
| bound `GET /api/v1/public/search?q=pidana` | 200 |
| same signature replayed with `q=perdata` | 401 `Invalid signature` |
| frontend pages (`/`, `/berita`, `/cms/login`) | 200, no signature errors |

Rollback: set `API_LEGACY_QUERY_BINDING=dual` and redeploy a pre-binding frontend only if also going to `off`; `dual` keeps the bound client working.

## Git history purge (2026-11-21)

`git filter-repo --invert-paths --path database-updated.sql --path cms-export.sql` rewrote 1,718 commits across 51 branches and 27 tags. A mirror backup was taken first at `/Users/macbook/Developer/php-web-cms-backup-2026-11-21.git`.

Verified after rewrite and force-push:

| Check | Result |
|---|---|
| local objects matching either dump path | 0 |
| local commits adding `AIzaSy` / bcrypt in `*.sql` | 0 / 0 |
| remote branch SHAs vs rewritten local | 0 mismatches |
| fresh mirror clone: dump paths | **2, via `refs/pull/*` only** |
| fresh mirror clone: branches/tags | 43 branches, 27 tags, clean |

Residual: GitHub keeps read-only `refs/pull/*` for every PR, so old commits remain fetchable by PR ref even after the force-push. Only GitHub Support can purge PR refs and cached views. Until then, treat the keys as compromised and complete the rotation runbook. Every pre-purge clone and fork also keeps the blobs; collaborators must re-clone.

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
