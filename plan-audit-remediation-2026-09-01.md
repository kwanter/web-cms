# Plan — Audit Remediation 2026-09-01 (refined)

## Objective

Land the uncommitted design run-8 + docker-dev work with a green check suite: fix the 1 test blocker and the 5 real defects found in the 2026-09-01 audit, batch the P3 nits, and leave per-phase conventional commits so every fix is individually revertable.

## Findings inventory

| ID | Sev | Finding | Verified location |
|----|-----|---------|-------------------|
| F1 | P1 | 3 vitest failures — stale assertions vs new markup | `home-tabs.test.tsx:41,48,57,72`, `public-chrome.test.tsx:131` |
| F2 | P2 | Double "Beranda" breadcrumb on ~19 routes | 10 `(public)/*.tsx` pages + 8 `cms-mappers/*.ts` + `pages.ts:14` ternary |
| F3 | P2 | Non-PDF attachments fall through to the `image` branch of the gallery map | `cms-mappers/posts.ts:122` (filter admits) + `:139` (fallback returns image); fix site: after `:134` |
| F4 | P2* | `.env` special-char fragility across the compose → container-env → printf → phpdotenv chain | `docker/backend/entrypoint.sh:39-79`, `docker-compose.yml:8-11,33-38`, `ops/DOCKER.md` |
| F5 | P2 | `migrate --seed` on every boot; seeder's ~17 unconditional `updateOrCreate` calls reset operator-customized settings/menus/posts | `entrypoint.sh:116`; seeder lines 120, 179-217, 236, 266, 294-338, 363-414 |
| F6 | P2 | Documented `docker compose run --rm backend composer install` dies: appended args hit the entrypoint as `MODE="composer"` → `fail "unknown mode"` | `ops/DOCKER.md:55`; `entrypoint.sh:6,129` |
| F7 | P3 | Pagination divergence: raw `<a>`/`<div>`/no-landmark vs `Link`/`<nav aria-label>`/`aria-live` | `schedule-pagination.tsx:34-56` vs `listing-pagination.tsx:33-53` |
| F8 | P3 | No canonical on `?page=N`; static `metadata` export can't see searchParams | `create-post-listing-page.tsx:46-49`, `lib/seo.ts:53-56` |
| F9 | P3 | Duplicate 7-declaration CSS block | `globals.css:7497-7505` (dupes 7471-7481) |
| F10 | P3 | Dead `font-display` class (next/font owns `--font-display` on `:root`; zero font tokens exist in `@theme inline`); dead `schedule-card--link` modifier | `schedule-card-list.tsx:80`, `:56` |
| F11 | P3 | `aria-labelledby={`stat-tab-${selected}`}` dangles when the tablist (ids) doesn't render (`groups.keys.length <= 1`) | `home-screen.tsx:131` vs `:107` |
| F12 | P3 | Missing EOF newlines | `home-screen.tsx`, `(public)/preview/sticky-menu/page.tsx` |
| F13 | P3 | `.dockerignore` missing `.env*`; compose `MYSQL_*` without `:?` required-interpolation | `.dockerignore`, `docker-compose.yml:8-11` |
| F14 | P3 | Container `storage:link` creates host-dangling absolute symlink; `WATCHPACK_POLLING` (compose:58, DOCKER.md:52) is a webpack-era knob, likely no-op under Turbopack; `serverExternalPackages` unverified against release build | `entrypoint.sh:117`, `next.config.ts:54` |

F2 fixture safety verified: `public-pages.test.tsx:175,194,220` pass `"Beranda / …"` strings as screen-data fixtures and assert heading/body text only — never breadcrumb text. The sweep must not touch them.

## Decisions (D1–D9 — defaults, override any before execution)

- **D1 (F2):** Strip the `"Beranda / "` prefix from the 19 breadcrumb strings. `ScreenIntro` already renders the linked Beranda crumb; label-only strings render as the final crumb. Not migrating callers to `crumbs` arrays — only post detail needs the middle-link trail.
- **D2 (F5):** Gate seeding on **users-table-empty** (checked post-migrate), not a marker file — `.env` lives on the bind mount and survives `down -v`, so an `.env`-presence marker would wrongly suppress seeding after a volume wipe. Documented behavior: operator deletes all users → next boot re-seeds.
- **D3 (F6):** Add a `composer` pass-through mode to the entrypoint so the documented `run --rm backend composer install` works verbatim.
- **D4 (F7):** Extract one shared pagination control parameterized by `basePath` + CSS class prefix; the two existing components become thin wrappers preserving their public props and CSS hooks.
- **D5 (F4):** Corrected diagnosis (audit's heredoc-expansion claim was wrong — shells don't re-expand substituted values). Harden by removing one interpolation layer (per-key `printf`, no heredoc), document `$`-escaping rules for `.env.docker`, and **prove the full chain** with a special-char login smoke test rather than asserting a bug exists.
- **D6 (F10):** No new `@theme` token. A token named `--font-display` would self-reference next/font's `:root` var of the same name, and the codebase's convention for fonts is plain CSS (`font-family: var(--font-display), serif` appears 9× in globals.css; zero font utilities used anywhere). Fix = drop the dead class, style the dialog title via CSS.
- **D7 (Phase 0):** Commit the current uncommitted tree **first** (message notes F1 known-red), then one commit per phase.
- **D8 (Phase 0):** Untracked tool dirs `.impeccable/` and `.video_agent/` are reproducible artifacts → add to `.gitignore`; track `PRODUCT.md`.
- **D9 (all phases):** Conventional commit messages (repo style): `test(frontend):`, `fix(frontend):`, `fix(docker):`, `refactor(frontend):`, `chore:`.

## Task graph

```
T0  Phase 0 baseline commit        [C: direct + git]   gates all commits (operator go-ahead)
T1  F1 test repairs                [C]                 independent
T2  F2 breadcrumb sweep            [C, 19 files]       independent
T3  F3 mapper fix + new test       [C, 2 files]        independent
T4  F4 printf .env generation      [C, entrypoint.sh]  ┐
T5  F5 seed gate                   [C, entrypoint.sh]  ├ same file/region → sequential
T6  F6 composer pass-through       [C, entrypoint.sh]  ┘
T7  F13+F14 docker config+docs     [C, compose/DOCKER.md/.dockerignore]  after T4–T6 (documents them)
T8  F9–F12 CSS+markup batch        [C, globals.css/schedule-card-list/home-screen]  independent
T9  F8 canonical metadata          [C, create-post-listing-page + 10 page configs]  independent
T10 F7 pagination unify            [B: small refactor, 3 files]  independent
T11 Phase 5 full verification      [bash]              after all above
```

T1/T2/T3 run in parallel; T4→T5→T6→T7 strictly sequential; T8/T9/T10 in parallel (disjoint files).

## Phases

### Phase 0 — Baseline commit (needs operator go-ahead)
1. Add `.impeccable/` and `.video_agent/` to `.gitignore` (D8).
2. Commit everything else as-is: run-8 remediation + docker dev stack + pagination + seeder nav item + PRODUCT.md. Message: `feat: design run-8 remediation + docker dev stack (tests known-red, see plan-audit-remediation-2026-09-01)`.
**Acceptance:** clean `git status`; tree matches the audited state.

### Phase 1 — F1 test repairs
- `home-tabs.test.tsx`: replace all four `"Topik sesudah"` → `"Item berikutnya"` (lines 41, 57, 72) and `"Topik sebelumnya"` → `"Item sebelumnya"` (line 48).
- `public-chrome.test.tsx:131`: parent nav item is now a disclosure button. Replace the link assertion with:
  - `getByRole("button", { name: "Publikasi" })` present with `aria-expanded` toggling on click, and
  - the panel link accessible as `getByRole("link", { name: /Kunjungi Publikasi/i })` (open the disclosure first if the panel is conditionally rendered).
  Keep the equivalent coverage — do not delete assertions.
**Acceptance:** `bun run test` green 388/388, none skipped. Commit `test(frontend): point nav/tab assertions at disclosure-run markup`.

### Phase 2 — F2 + F3 frontend defects
- **F2:** in the 10 page configs (relaas, kegiatan, artikel, prestasi, ucapan, liputan, berita, pengumuman, lelang — note `status` has none) and 8 mappers (contact, maklumat, gallery, survey, schedule, statistics, search, applications): `breadcrumb: "Beranda / X"` → `breadcrumb: "X"`. In `cms-mappers/pages.ts:14`: `isKetuaPage ? "Pengantar Ketua" : "Halaman"`.
- **F3:** in `posts.ts`, insert after line 134:
  ```ts
  if (item.media_type === "attachment") {
    // Non-PDF attachments have no gallery rendering; PDFs returned above.
    return null;
  }
  ```
  (The `.filter` at :141 already drops nulls.) While editing, simplify the redundant template literal at :100 to `breadcrumb: categoryLabel(post.type_category)`.
- **New test** `src/lib/cms-mappers/posts.test.ts` (convention: sibling `shared.test.ts`): fixture post with three media — `attachment`+`application/pdf` → `pdf_viewer`; `attachment`+docx mime → excluded; `attachment`+null mime → excluded.
**Acceptance:** `grep -rn 'Beranda / ' src` → only the 3 test fixtures; new test + full suite green. Commit `fix(frontend): single Beranda crumb on listing screens; exclude non-PDF attachments from gallery`.

### Phase 3 — Docker batch (F4, F5, F6, F13, F14)
All edits in `docker/backend/entrypoint.sh`, then config/docs. **Entrypoint is COPYed into the image — every entrypoint change here requires `docker compose build backend`, not just restart.**

- **F4 (entrypoint.sh:37-81):** replace the unquoted heredoc with a `printf` block — static lines single-quoted, dynamic lines double-quoted, one redirection:
  ```sh
  {
    printf '%s\n' 'APP_NAME="PN Tanah Grogot CMS"'
    printf '%s\n' 'APP_ENV=local'
    # …static lines…
    printf '%s\n' "APP_URL=${APP_URL}"
    printf '%s\n' "DB_PASSWORD=${DB_PASSWORD}"
    # …remaining dynamic lines…
  } > .env
  ```
- **F5 (entrypoint.sh:114-118):** replace `php artisan migrate --force --seed` with:
  ```sh
  php artisan migrate --force
  SEEDED=$(php -r 'try { $p = new PDO(sprintf("mysql:host=%s;port=%s;dbname=%s", getenv("DB_HOST"), getenv("DB_PORT"), getenv("DB_DATABASE")), getenv("DB_USERNAME"), getenv("DB_PASSWORD")); echo $p->query("SELECT COUNT(*) FROM users")->fetchColumn(); } catch (Throwable) { echo "0"; }')
  if [ "$SEEDED" = "0" ]; then
      echo "[entrypoint] fresh database, seeding..."
      php artisan db:seed --force
  fi
  ```
  (Runs in the serve branch only; queue mode unchanged. Post-migrate the `users` table exists, so the count is reliable.)
- **F6 (entrypoint.sh, right after `cd /app/backend`):**
  ```sh
  if [ "$MODE" = "composer" ]; then
      shift
      exec composer "$@"
  fi
  ```
- **F13:** `.dockerignore` += `.env*`, `backend/.env`, `**/*.sqlite`. Compose lines 8-11 → `${MYSQL_DATABASE:?set in .env.docker}` style for all four `MYSQL_*` vars.
- **F14:** after `storage:link` (entrypoint.sh:117), normalize to relative: `ln -sfn ../storage/app/public backend/public/storage` — wait for `php artisan storage:link` first, then replace the absolute link it creates. `WATCHPACK_POLLING`: first verify HMR latency on the macOS bind mount; if acceptable, delete compose:58 and DOCKER.md:52 (dead webpack-era knob — do not invent a Turbopack replacement); only if genuinely broken, research Turbopack's documented option then.
- **DOCKER.md accuracy pass:** :16 ("runs `migrate --seed`" → "migrates; seeds only a fresh database"), :44 and :53 stay true under the gate (reword if ambiguous), :55 now works via D3.

**Scratch-stack smoke (before touching the real stack):** compose ports are hardcoded (3000/8000), so a second project collides — stop the real stack first (volumes kept):
```bash
docker compose --env-file .env.docker down
cp .env.docker /tmp/web-cms-audit.env
# edit scratch env: ADMIN_INITIAL_PASSWORD=P4$$w0rd-audit   (compose decodes $$ → $)
docker compose build backend
docker compose -p web-cms-audit --env-file /tmp/web-cms-audit.env up -d
docker compose -p web-cms-audit exec backend printenv ADMIN_INITIAL_PASSWORD   # expect: P4$w0rd-audit
```
Then: (a) login at `:3000/cms/login` with `P4$w0rd-audit` — proves the whole chain (compose `$` decode → container env → printf → backend/.env → phpdotenv → bcrypt seed); (b) persistence — update a menu label via `artisan tinker` inside the container, `docker compose -p web-cms-audit restart backend`, verify the edit survived and no duplicate menu rows appeared; (c) teardown `docker compose -p web-cms-audit down -v`, then `docker compose --env-file .env.docker up -d` to restore the real stack.
**If (a) fails:** the `$` value is being mangled upstream of bcrypt — add an entrypoint guard that warns loudly when any credential value contains `$`, and document "avoid `$` in `.env.docker` values or escape as `$$`". Do not ship silent corruption either way.

**Acceptance:** smoke passes both (a) and (b); real stack boots and serves `:8000/admin` 200. Commit `fix(docker): seed only fresh databases, literal .env generation, composer pass-through mode`.

### Phase 4 — Frontend P3 batch (F7–F12, F8)
- **F9:** delete `globals.css:7497-7505` (verbatim duplicate of 7471-7481).
- **F10:** `schedule-card-list.tsx:56` drop the dead `schedule-card--link` class; `:80` drop `font-display` and instead give the DialogTitle a CSS hook (e.g. `schedule-dialog__title`) with `font-family: var(--font-display), serif;` in globals.css, matching the 9 existing display-font rules.
- **F11:** `home-screen.tsx:131` → `aria-labelledby={groups.keys.length > 1 ? \`stat-tab-${selected}\` : undefined}`.
- **F12:** add EOF newlines to `home-screen.tsx` and `preview/sticky-menu/page.tsx`.
- **F8:** `create-post-listing-page.tsx` — add optional `basePath?: string` to `PostListingConfig`; convert the static `metadata` export (line 48) to:
  ```ts
  async function generateMetadata({ searchParams }: { searchParams: Promise<{ page?: string }> }): Promise<Metadata> {
    const pageNum = Math.max(1, Number((await searchParams).page) || 1);
    const base = buildListingMetadata(config.metadataTitle, config.metadataDescription);
    if (pageNum > 1 && config.basePath) {
      return { ...base, alternates: { canonical: config.basePath } };
    }
    return base;
  }
  return { default: ListingPage, generateMetadata };
  ```
  Then add `basePath: "/<route>"` to each of the 10 listing page configs. Page 1 keeps the default canonical-free metadata.
- **F7 (D4):** new `frontend/src/components/public/pagination-control.tsx`:
  ```tsx
  function PaginationControl({ basePath, currentPage, lastPage, classPrefix }: {
    basePath: string; currentPage: number; lastPage: number; classPrefix: string;
  })
  ```
  Renders `<nav aria-label="Navigasi halaman">` + `next/link` prev/next + `aria-live="polite"` info (listing arrangement). `ListingPagination`/`SchedulePagination` become thin wrappers passing their prefix; `schedule-pagination__controls` wrapper is retired — fold its CSS into the nav rules in globals.css. Page math copied verbatim from the existing components.
**Acceptance:** suite + `bun run typecheck` + `lint` + `check:isr-manifest` green. Commit `refactor(frontend): shared pagination control, canonical paginated listings, a11y/CSS nits`.

### Phase 5 — Full verification
1. Frontend suite: `bun run test && bun run typecheck && bun run lint && bun run check:client-boundary && bun run check:isr-manifest`.
2. Visual pass on the docker stack: `/berita` and `/jadwal-sidang` show exactly one linked Beranda; post detail shows Beranda → category (linked) → title; schedule pagination page 2 with an active filter keeps the filter in the URL; perkara Dialog opens with display font applied.
3. Release-build check (F14 tail): `bun run build:release` against the running docker backend — confirms `sanitize-html` resolves in standalone output and the ledger updates. If no backend reachable, run `bun run build:validation` for the structural pass and defer the standalone check to CI.
**Acceptance:** everything green; findings inventory fully closed.

## Risks & failure modes

- **Entrypoint rewrite breaks first boot** (F4/F5): exercised on a scratch project before the real stack; Phase 0 commit preserves the working version; real `db_data` never wiped. The gate's PDO probe reuses the exact connection pattern already proven at entrypoint.sh:92-108.
- **`$` credential still mangled upstream** (F4): the smoke test detects it end-to-end; fallback is a loud entrypoint warning + docs, never silent corruption.
- **Breadcrumb sweep misses a caller:** grep gate (zero hits outside fixtures) + visual pass on 3 routes.
- **Seed gate seeds a populated DB / skips a fresh one:** count check runs strictly after migrate; smoke covers both paths (fresh volume seeds; second boot preserves an operator edit).
- **Pagination unify regressions:** page math copied verbatim; CSS class hooks preserved via prefix; manual filter+page check.
- **F8 canonical misfire:** applied only when `page > 1` **and** `basePath` configured; page 1 metadata untouched.
- **generateMetadata conversion** changes render timing (static → dynamic metadata per request): these listing pages already render dynamically via `searchParams` in the page function, so no new dynamic boundary is introduced — confirmed by `check:isr-manifest` staying green.

## Rollback

- One conventional commit per phase (D7/D9): `git revert <phase-sha>` is surgical.
- Docker batch: `git checkout <phase-0-sha> -- docker/ ops/DOCKER.md docker-compose.yml .dockerignore`, then `docker compose build backend`.
- Scratch project (`-p web-cms-audit`) isolates all smoke testing; nothing here runs `down -v` against the real stack.

## Effort estimate

Half a day including docker smoke tests and the release build. Phases 1–2 (~1 hour) unblock a green-test commit on their own if landing early matters.
