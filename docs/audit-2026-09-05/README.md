# Audit 2026-09-05 — Security & Tech Debt (delta audit)

**State audited:** master `eb3ca35` (release 1.8.0 + CI-resilience commits), working tree holding 6
modified docs files from a separate session (not adjudicated here).
**Base for delta:** commit `2206bc4` (2026-09-01 security-audit state) → `eb3ca35`, 36 commits.

## Method

1. Delta review of every commit since the 2026-09-01 audit (`git diff --stat 2206bc4..HEAD`).
   Backend `app/`, `routes/`, `config/`, `database/migrations/`, and `packages/updater/` changed
   **only in the five audited fix commits themselves** (65b6a6e, a973778, 5e9b93e, 4fddf2a, 62d69ee —
   ExternalLink/SafeFilename additions, preview ownership, login timing, RSS ingest). No other
   backend source or config drift.
2. Manual re-verification of the security-critical surface: route/middleware matrix
   (`routes/api.php`), `ValidateApiSignature`, `PostPolicy::preview`, `LoginController`,
   `MediaFileController` policy coverage, `MediaFileService::buildBulkZip`, `RssSyncService`,
   `frontend/src/lib/cms-mappers/shared.ts` (`safeRemoteUrl`), `sanitize-html.ts` config,
   `next.config.ts` CSP/headers, contact/social mapper diff, all `dangerouslySetInnerHTML` sites,
   visitor-beacon proxy, both CI workflow diffs.
3. Tooling: `composer audit --locked`, pint `--test`, phpstan (with correct memory limit),
   `bun audit` + `bun outdated` + `tsc --noEmit`, Mimosa deep scan
   (`scan-2026-09-05T11-47-01.509Z-588b894acee5`, seal `sha256:0220...58a9`).

## Verdict

**No new exploitable security findings.** The 2026-09-01 verdict carries forward unchanged; all
five audited fixes verified still in place and correct. Findings below are dependencies, carried
residuals, and debt.

## Security findings

### P2 — dependency (new since last audit; one-commit fix)

Frontend `bun audit`: **50 advisories (20 high / 25 moderate / 5 low). All 20 highs are
dev-chain** (eslint/glob brace-expansion, browserslist, fast-uri via shadcn CLI, jsdom/ws, vite
Windows-only, hono/express via the shadcn MCP tool chain). Two **prod-relevant** advisories:

1. `sanitize-html@2.17.6` (direct prod dep, `frontend/src/lib/sanitize-html.ts`) — stored-XSS via
   SVG SMIL URI-list scheme-policy bypass (GHSA-g8qq-57p8-ggw5, fixed ≥ 2.17.7).
   **Not exploitable as configured**: the bypass needs SMIL elements (`animate`, `set`,
   `animateMotion`), which are not in `ALLOWED_TAGS`, and `javascript:` hrefs are still rejected by
   the default scheme policy. Bump anyway — sanitizer advisories should not be carried.
2. `@tiptap/core@3.30.0` (admin editor) — `mergeAttributes()` prototype pollution → inherited
   executable DOM attributes (GHSA-cp6q-959q-f8rh, fixed 3.30.4; 3.31.3 current). Admin-side only.

Fix: `bun update sanitize-html @tiptap/core` (or full `@tiptap/*` set to 3.31.3 — they are all at
3.30.0) in one chore commit. Backend `composer audit --locked` is clean.

### Carried residuals from 2026-09-01 (status re-verified, unchanged)

- **EMBED_HOSTS vs frame-src drift** — `shared.ts:39-45` still includes `player.vimeo.com` while
  `next.config.ts:48` frame-src whitelists YouTube only. Vimeo embeds pass the sanitizer and get
  frame-blocked in the browser (availability bug, not a hole). Decide: add vimeo to frame-src or
  drop it from EMBED_HOSTS.
- **Runtime HMAC does not sign the query string** — `ValidateApiSignature.php:143-150`, documented
  in code as the accepted risk profile; build-v1 does canonicalize queries. Fold at next protocol
  bump.
- **`maklumat.ts:37` href** — still built via `resolveBrowserMediaUrl()` without scheme
  validation; input is admin_it-authored settings, so unchanged low risk.
- **ADR-004 nonce CSP** and **prod TRUSTED_PROXIES value** — still operator-owned.

### P3 hardening notes

- CSP `img-src 'self' data: https:` allows any HTTPS image host (loose but common).
- `script-src 'unsafe-inline'` remains load-bearing (ADR-003); re-open trigger was met and closed —
  keep ADR-004 on the backlog.
- `sanitize-html` allowlist includes `svg/path/line/polyline`; deliberately keep SMIL/animation
  tags and `foreignObject` out (the new advisory reinforces this).

### Verified clean this pass

Route/middleware matrix (destructive ops admin_it; staff media mutations policy-gated per file —
`MediaFileController` authorizes update/rename/replace/trash/bulk paths); visitor beacon proxied
through `frontend/src/app/api/visitors/route.ts` so the unsigned browser never hits the signed
group directly; signature middleware fails closed in production (64-hex distinct pair, hash_equals,
build-v1 GET-only); all 3 `dangerouslySetInnerHTML` sites go through `sanitizeHtml()`; new
`social-icon.tsx` glyphs are static markup; all contact/social/APH hrefs flow through
`safeRemoteUrl({allowRelative:true})` with failing entries dropped; release.yml retry loop fails
closed after 3 attempts with per-attempt `.next`/ledger reset, build-step scope only; backend.yml
composer audit `continue-on-error` is `pull_request`-keyed only — release path (event=push via
reusable call) stays blocking; `pull-requests:read` grant is minimal; deps bump lock shows
filament v4.12.8 / livewire v3.8.7 / commonmark 2.10.0.

**Mimosa:** 152 findings (37 high / 115 medium) vs 161 baseline (39/122) — nothing new; run status
`inconclusive` (partial call graph, same as baseline). Highs are the previously adjudicated
clusters: `ops/scripts/export-sqlite-to-mysql.py` (6× sql-injection pattern), minified Filament
bundles in `backend/public/js`, `ArtifactVerifier` command-injection false positive
(`escapeshellarg`), updater config docblock "hardcoded credential". Do not quote the raw count as
"37 real vulnerabilities".

## Tech debt

**Quick wins (<1h)**
1. Frontend dependency bump per P2 above + `lucide-react` 1.31→1.41 (minor). One commit.
2. Dev-chain audit noise: dependabot grouping (CI-resilience plan Task 3, operator decision) or a
   periodic `bun audit fix` on dev deps.

**Medium (hours–days)**
3. Feature-test gaps (by controller-class grep, cross-checked against route-level tests —
   coverage may exist indirectly via contract tests): AdminRssController, AdminVisitorController,
   AuditLogController, DashboardController, admin SurveyController, admin ApplicationController
   CRUD, WordPressImportController (gated, lower value), public VisitorController beacon limits,
   MeController/LogoutController. Authz-focused tests are the highest value; CRUD contract tests
   already cover several of these via `AdminListEndpointsContractTest`.
4. phpstan-baseline.neon carries **349** baselined messages at level 6. CI already fails on growth
   (count grep); consider a burn-down target per touched file.
5. `frontend/src/lib/cms-transport.ts` at 850 LOC is the largest non-sealed frontend file. Split is
   possible but the shared runtime contract was explicitly protected before (transport-level retry
   rejection) — only touch with a plan.
6. EMBED_HOSTS/frame-src sync (residual above) — decide and codify in a test so the two lists can't
   drift silently.

**Large / known-decided (do not reopen without an ADR)**
7. Updater V2 oversized files: BootstrapService 1047, NonceAuthority 991, FrontendOperationService
   938 LOC — sealed per ADR-001 (LOC ratchet 12,955). V1 deletion (~5k LOC) sanctioned but gated on
   the never-run B1 staging drill. Recovery-runner relocation blocked on `LayoutMap::runnerPath`.
8. WordPress importer fossil (542/508/465 LOC sub-importers) — removal rejected twice; env-gated.
9. Hand-maintained wire-type mirrors (`cms-types.ts` 550 / `cms-admin-types.ts` 634) — by design
   per ADR-002 (codegen rejected); contract tests pin them.
10. Near-zero TODO/FIXME debt in app code (one `@deprecated` alias in `use-admin-resource.ts:31`)
    — hygiene is good.

## Checks run (2026-09-05, local)

| Check | Result |
|---|---|
| `composer audit --locked` (backend) | clean |
| `pint --test` (backend) | clean |
| phpstan level 6 + baseline (`-d memory_limit=1G`) | 0 errors (349 baselined) |
| `bun run typecheck` (frontend) | clean |
| `bun audit` (frontend) | 50 advisories; 20 high all dev-chain; 2 prod-relevant (P2 above) |
| `bun outdated` (frontend) | tiptap set 3.30.0→3.31.3, lucide-react 1.31→1.41 |
| Mimosa deep scan | 152 (baseline 161), inconclusive call-graph, no new identities |
| Test suites | not re-run locally — CI green on `eb3ca35` (994 backend / 404 frontend per CI-resilience plan evidence) |

## Notes for the next release

Nothing here blocks a release. Suggested order: dependency-bump commit (P2.1) → EMBED/frame-src
decision → test-gap authz tests. Full CI-resilience acceptance (release ships without manual
rerun) is still pending the operator's next release cut.
