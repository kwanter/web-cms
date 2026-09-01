# Plan — Security Remediation 2026-09-01 (refined v2)

## Objective

Close the stored-XSS chain and harden the remaining P2/P3 findings from the 2026-09-01 security audit (memory: `web-cms-security-audit-2026-09-01`; audited state `2206bc4`), every fix carrying a regression test. All fix sites below are verified against the working tree as of this plan's writing.

## Findings inventory (verification-corrected)

| ID | Sev | Finding | Verified location |
|----|-----|---------|-------------------|
| S1 | P2 | External-feed `link_url` stored verbatim, rendered raw as `href` — `javascript:` from a compromised/MITM'd feed = persistent stored XSS | `RssSyncService.php:72` (ingest, confirmed inside the `updateOrCreate` payload), `rss-sidebar-widget.tsx:54` (render) |
| S2 | P2 | Staff-authored URLs reach public hrefs unvalidated. **`mapMenu` recurses** (`children: (menu.children ?? []).map(mapMenu)`, shared.ts:200) — one fix covers nested items | `shared.ts:200-206` (mapMenu), `:277` (mapApplicationListItem `href: application.url_link`), `:315-322` (mapApplicationSlide — also derives `target` from the RAW url), `contact.ts:21-33` (socialItems/aphLinks: `href` raw, `meta: href` raw-as-text — safe but inconsistent after fix) |
| S3 | P2 | `TRUSTED_PROXIES` read but undocumented — behind any prod proxy, throttle buckets collapse to one shared IP = platform-wide login-DoS | `bootstrap/app.php:68`; absent from `backend/.env.example` (grep-verified) |
| S4 | P2→P2- | `PostController::preview()` has no `authorize()` — mints 15-min **bearer** signed URLs for other authors' drafts. **Scope note: one site covers both posts and pages** (`post_type` branch, `:169-170`). Severity framing: the PostPolicy docblock (`view` returns true by design) means staff can already read any draft in-panel — the gap is converting panel access into an unauthenticated, shareable link, not gaining read access | `PostController.php:166-175`; `PostPolicy.php` (update = admin_it or owner, `:38-44`; docblock explains view's intent) |
| S5 | P2 | CSP `script-src 'unsafe-inline'` load-bearing — ADR-003's own reopen trigger ("stored-XSS finding or first-class nonce support") is now met; the config comment itself cites it | `next.config.ts:41-43` |
| S6 | P3 | CSP missing `base-uri`, `form-action`, `object-src` (confirmed against the actual directive array, `next.config.ts:36-47`) | same |
| S7 | P3 | Post-media `embed_url` bypasses `safeRemoteUrl` (`posts.ts:129` passes raw); the lightbox iframe branch keys off `src.includes("youtube.com")` substring on `type === 'video'` items (`news-detail-screen.tsx:75-77`) — note the branch lives in the media lightbox, so the fix is mapper-side validation plus a host check where the branch renders; CSP `frame-src` currently contains it | `posts.ts:129`, `news-detail-screen.tsx:70-90` |
| S8 | P3 | Zip-slip: client `original_name` stored raw (`MediaUploadAction.php:47` `original_name => $file->getClientOriginalName()`), used as zip entry name (`MediaFileService.php:345` `$zip->addFile($filePath, $file->original_name)`). The sanitize pattern already exists in `bulkRename` (`MediaFileService.php:233-236`, `/^[\w\-. ]+$/` + length cap) | both sites |
| S9 | P3 | Login timing enumeration: `Auth::attempt($request->validated())` (`LoginController.php:21`) runs bcrypt only when the NIP exists | `LoginController.php:20-27` |
| S10 | P3 | Docker publishes 3306/8000/3000 on all interfaces; generated `.env` world-readable | `docker-compose.yml:14-15,43-44,63-64`; `entrypoint.sh:76` |
| S11 | P3 | CORS falls back to hardcoded test origin; preflight already has a `warn()` helper (line 46) and a config-checks section (~lines 100-145) to host the new checks | `config/cors.php:7`, `ops/scripts/cpanel-preflight.sh` |
| S12 | P3 | Runtime HMAC doesn't sign the query string — ACCEPTED, deferred to the next protocol bump (build-v1 fixed it); no task | `cms-transport.ts:284-291` |

## Key design fact (drives S2)

`safeRemoteUrl()` (`cms-mappers/shared.ts:46`) **drops relative URLs** (sentinel-origin branch, line 54), and menu/application URLs are usually internal relative paths. Naive application would break every internal nav link. Fix: add `allowRelative` — scheme checks always run first, so `javascript:`/`data:` can never reach the relative pass-through. Existing test `shared.test.ts:14` (`"/relative/path"` → null) must keep passing with the default off.

## Decisions (D1–D7 — defaults, override before execution)

- **D1 (S1):** Ingest: keep `link_url` only when it parses with an http/https scheme; otherwise fall back to the feed's configured `$url`. Also `strip_tags()` the stored `summary`. Render: `safeRemoteUrl(item.link_url)` (no `allowRelative`); null → render the title as plain text.
- **D2 (S2):** `allowRelative` option per above. `mapMenu`: `href: safeRemoteUrl(menu.url, { allowRelative: true }) ?? "/"` — recursion covers children automatically. `mapApplicationListItem`: same expression. `mapApplicationSlide`: compute the validated URL once, use it for both `href` and the `target` derivation (`url?.startsWith("http") ? "_blank" : "_self"`). `contact.ts`: validate with `allowRelative: true`, **filter** invalid entries out of `socialItems`/`aphLinks` (a social icon linking "/" is worse than absent); `meta` shows the validated value or is dropped with the entry.
- **D3 (S4):** Enforce: add a `preview` ability to `PostPolicy` mirroring `update` (`AdminRole::isAdminIt($user) || $post->author_id === $user->id`), and open `preview()` with `$this->authorize('preview', $post)` **after** the existing `abort_unless` (or before — either order; authorize first reads better). Update the policy docblock: minting bearer links follows update-ownership; panel read-scoping stays unchanged. One-commit revert if the newsroom needs cross-author previews.
- **D4 (S3):** Document `TRUSTED_PROXIES` in `backend/.env.example` + the cPanel runbook; preflight **warns** (existing helper) when unset/empty. Real prod value = operator's to verify.
- **D5 (S5):** Nonce-CSP (ADR-004) is out of scope — needs its own design + cPanel release-build testing. This plan closes the injection paths, adds the missing directives, and appends an ADR-003 status note.
- **D6 (S10):** `127.0.0.1:` prefix on the three compose publishes only (in-container `0.0.0.0` binds stay — container networking requires them). `chmod 600 .env` in the first-boot block only — a global `umask 077` would also restrict `filament:assets` output and the bind-mounted host tree. **Flag before executing if anything consumes the dev stack from another LAN device.**
- **D7 (S8):** Sanitize at ingest AND at zip use. Single shared helper `App\Support\SafeFilename::normalize(?string $name): string` = `basename()` + `preg_replace('/[^\w\-. ]+/', '_', ...)` + collapse repeats + length cap (100) + `'file'` fallback — used by `MediaUploadAction` and at the `addFile` call.

## Task graph

```
T1  S1 RSS: ExternalLink helper + ingest + widget render   [B, backend+frontend]
T2  S2 allowRelative + mapMenu/apps/contact                [B, shared.ts + 2 mappers]
T3  S4 preview policy + controller + tests                 [C, backend]
T4  S8 SafeFilename + 2 sites + test                       [C, backend]
T5  S9 login dummy-hash                                    [C, backend]
T6  S6+S7 CSP directives + embed validation                [C, frontend]
T7  S10 docker binds + .env perms + scratch boot           [C, docker]
T8  S3+S11 env example + runbook + preflight warns         [C, ops]
T9  Full verification + ADR note + memory update           [bash]
```
T1/T2/T3-T5/T6/T7/T8 disjoint — parallelizable. S12: no task.

## Phases

### Phase 1 — URL validation batch (S1, S2)
**Backend ingest (T1):** new `backend/app/Support/ExternalLink.php`:
```php
public static function normalizeHttpUrl(?string $raw, ?string $fallback = null): ?string
{
    $raw = trim((string) $raw);
    if ($raw === '') return $fallback;
    $scheme = parse_url($raw, PHP_URL_SCHEME);
    $host = parse_url($raw, PHP_URL_HOST);
    if (! in_array(strtolower((string) $scheme), ['http', 'https'], true) || ! $host) {
        return $fallback;
    }
    return $raw;
}
```
`RssSyncService.php:72`: `'link_url' => ExternalLink::normalizeHttpUrl($item->link ?? null, $url)` (the configured feed URL is already fetched through `SafeOutboundUrl`, so it is a working http(s) URL), and `'summary' => strip_tags(trim((string) ($item->description ?? '')))`. New `tests/Unit/Support/ExternalLinkTest.php`: `javascript:alert(1)` → fallback; `https://ok.example/a` → kept; `//hostless` → fallback; `"/relative"` → fallback; empty → fallback.

**Frontend (T1+T2):**
- `shared.ts:46`: add `allowRelative = false` to the options; in the sentinel branch return `value` when the option is set (after the try/catch — a `javascript:`-schemed input never reaches it because the protocol check rejects first; add a comment saying exactly that).
- `rss-sidebar-widget.tsx:54` (read the component first): `const linkUrl = safeRemoteUrl(item.link_url);` — render the existing `<a>` when non-null, otherwise the title in a plain element carrying the same className.
- `mapMenu`/`mapApplicationListItem`/`mapApplicationSlide`/`contact.ts` per D2 (slide: one `const url = safeRemoteUrl(...)` reused for href + target).
- Tests: extend the existing `describe("safeRemoteUrl")` block (`shared.test.ts:11`) with: `allowRelative` keeps `/berita?x=1`, drops `javascript:` even with the option on, keeps `//evil.com` (protocol-relative resolves to https — document as accepted: it is a real absolute URL), drops relative when option off; add mapMenu/mapApplication/contact cases with a `javascript:` fixture asserting the `/` fallback / filtered array.

**Acceptance:** all new tests green; full vitest green; grep proves no other `href:` mapper sites feed from API strings (`grep -n "href:" frontend/src/lib/cms-mappers/*.ts` — review the list, cover any stragglers).

### Phase 2 — Backend hardening (S4, S8, S9)
- `PostPolicy`: add
```php
public function preview(User $user, Post $post): bool
{
    return $this->update($user, $post);
}
```
and extend the class docblock with one line: "preview mints a bearer signed URL, so it follows update ownership." `PostController::preview()` (`:166`): first line `$this->authorize('preview', $post);`. Test in the Admin Post feature test (grep `backend/tests/Feature/Api/V1/Admin/`): staff minting for another author's draft → 403; own draft → 200 + `preview_url`; admin_it for any → 200.
- `backend/app/Support/SafeFilename.php` per D7; `MediaUploadAction.php:47`: `'original_name' => SafeFilename::normalize($file->getClientOriginalName())`; `MediaFileService.php:345`: `$zip->addFile($filePath, SafeFilename::normalize($file->original_name))`. Unit test: `../../etc/shell.php` → `.._.._etc_shell.php`-shaped safe name; `""` → `file`; `résumé.final.docx` → word-char collapse; length cap enforced.
- `LoginController.php:21`: before `attempt()`:
```php
$credentials = $request->validated();
if (! User::query()->where('nip', $credentials['nip'])->exists()) {
    Hash::make(Str::random(12)); // equalize timing with the bcrypt path
}
if (! Auth::guard('web')->attempt($credentials)) { ... unchanged ... }
```
imports: `App\Models\User`, `Illuminate\Support\Facades\Hash`, `Illuminate\Support\Str`. Existing Auth feature tests must stay green unchanged.
**Acceptance:** full `composer test` green; pint + phpstan clean.

### Phase 3 — CSP + embed validation (S6, S7)
- `next.config.ts` directive array (`:36-47`): append `"base-uri 'self'", "form-action 'self'", "object-src 'none'"` before the `.join("; ")`. Update the ADR-003 comment: injection paths closed (see security plan), nonce support still pending.
- `cms-mappers/posts.ts:129`: `const embedUrl = safeRemoteUrl(item.embed_url, { embed: true });` → return null when null (the existing filter drops it). Export `isEmbedHost(url: string): boolean` from `shared.ts` (wraps the `EMBED_HOSTS` set). `news-detail-screen.tsx` (read the full component first — the substring check sits in the media lightbox on `type === 'video'` items): replace `src.includes("youtube.com") || src.includes("youtu.be")` with `isEmbedHost(new URL(src).hostname)`-style exact-host check — do not key off `video_embed` type alone unless the full read shows the lightbox normalizes types; goal: no substring matching anywhere.
**Acceptance:** vitest + `bun run build:validation` green.

### Phase 4 — Docker loopback + secrets perms (S10)
- `docker-compose.yml`: `127.0.0.1:${DB_HOST_PORT:-3306}:3306`, `127.0.0.1:8000:8000`, `127.0.0.1:3000:3000`.
- `entrypoint.sh` first-boot block: after the `printf ... > .env` / "written" echo, `chmod 600 .env`.
- `ops/DOCKER.md`: one line — stack is loopback-only by default; edit the compose prefixes to expose beyond localhost deliberately.
**Acceptance:** `sh -n`; `docker compose --env-file .env.docker config --quiet`; scratch boot (`-p web-cms-audit`, procedure in `plan-audit-remediation-2026-09-01.md` Phase 3) seeds and serves; `lsof -iTCP:3306 -sTCP:LISTEN` shows `localhost` only; real stack restarted warm ("already seeded, skipping seed" in logs).

### Phase 5 — TRUSTED_PROXIES + CORS (S3, S11)
- `backend/.env.example`: documented `TRUSTED_PROXIES=` entry — when to set (any proxy/CDN in front), example value, and the failure mode (unset behind a proxy → shared rate-limit bucket → login lockout).
- cPanel runbook (`ops/CPANEL_DEPLOYMENT.md` or `ops/ENVIRONMENT.md` — grep which documents env vars): short "Behind a proxy/CDN" subsection.
- `ops/scripts/cpanel-preflight.sh`: in the config-checks section (~100-145), `warn "TRUSTED_PROXIES is unset — if a proxy/CDN fronts this host, rate limiting collapses to one shared IP bucket"` when unset/empty, and a hard `fail` when `FRONTEND_URL` is unset for admin deploys (the CORS fallback is the test origin — S11).
**Acceptance:** `sh -n` clean; preflight still exits 0 against the current local config with warnings only.

### Phase 6 — Verification + record-keeping
1. Full suites both sides (backend `composer test` + pint + phpstan; frontend vitest + typecheck + lint + `check:client-boundary` + `build:validation`).
2. Manual XSS probe on the docker stack: tinker-insert an RssItem with `link_url: "javascript:alert(1)"` → sidebar renders plain title; tinker-set a menu `url` to `javascript:alert(1)` → nav renders href `/`; delete probe rows.
3. `docs/adr-003-csp-unsafe-inline.md`: append status note — reopen trigger met 2026-09-01, injection paths closed (commit refs), nonce CSP planned as ADR-004.
4. Per-phase conventional commits: `fix(security): ...` ×3 (URLs / backend / CSP+embed), `fix(docker): loopback-only published ports, 0600 generated .env`, `docs(security): TRUSTED_PROXIES guidance + preflight checks`.

## Risks & failure modes

- **Internal-link regression** (S2): the reason `allowRelative` exists — explicit `/berita`-style cases in every touched mapper's test.
- **RSS widget layout** when a link is invalid: plain-title element must carry the anchor's className; verify visually once on the dev stack.
- **Stored malicious rows predate the ingest fix** (S1): render-side validation neutralizes them; optional one-off RSS re-sync (admin_it route) normalizes stored values — note in commit.
- **preview() enforcement surprises the newsroom** (D3): operator decision, one-commit revert.
- **`form-action 'self'`** breaks an offsite form post (none known — admin SPA and public search are same-origin; watch the manual pass).
- **Loopback binds** break LAN consumers of the dev stack (D6): operator flag before executing.
- **`isEmbedHost` strictness** drops a legitimate new provider (e.g., a court-hosted video host later): the EMBED_HOSTS set is the extension point — document in the helper comment.

## Rollback

- One conventional commit per phase — `git revert` is surgical.
- Docker phase validated on the scratch project before the real stack restarts; real `db_data` untouched; entrypoint change is a one-line `chmod`.
- CSP directives are three strings in one config — revert restores exact prior headers.

## Effort estimate

Half a day: Phases 1–3 ~3.5 h (tests included), Phases 4–5 ~45 min, Phase 6 ~30 min. Phases 1–2 alone close the exploitable chain — land those first if time-boxed.
