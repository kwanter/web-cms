# Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Five improvements from the 2026-08-21 architecture review: phpstan baseline ratchet, zero-noise lint, next-env.d.ts churn fix, posts composite index, CSP risk formally re-accepted.

**Architecture:** Guards + small fixes + one migration + one ADR. No feature changes, no new deps. WordPress importer explicitly EXCLUDED (operator decision, 2026-08-21); CSP nonce rejected in favor of documented re-acceptance (ADR-003).

**Tech Stack:** GitHub Actions, ESLint 9 flat config, Laravel migrations, Markdown.

---

### Task 1: PHPStan baseline ratchet in CI

Baseline: 349 `message:` entries in `backend/phpstan-baseline.neon` (verified 2026-08-21). Without a guard it creeps back toward 400.

**Files:**
- Modify: `.github/workflows/backend.yml` (after the "PHPStan static analysis" step, ~line 133)

- [ ] **Step 1: Add ratchet step**

```yaml
      - name: PHPStan baseline ratchet
        # Baseline must only shrink. Count of baselined errors is capped at the
        # 2026-08-21 level; regenerate-baseline commits must lower this cap.
        working-directory: backend
        run: |
          COUNT=$(grep -c 'message:' phpstan-baseline.neon)
          echo "baseline entries: $COUNT (cap 349)"
          test "$COUNT" -le 349
```

- [ ] **Step 2: Verify logic locally**

Run: `cd backend && COUNT=$(grep -c 'message:' phpstan-baseline.neon) && test "$COUNT" -le 349 && echo ok`
Expected: `ok` (349 ≤ 349).

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/backend.yml
git commit -m "ci(backend): ratchet phpstan baseline at 349 entries"
```

---

### Task 2: Zero-warning lint

24 warnings, verified inventory 2026-08-21. Fixes by class:

**2a. Ignore generated coverage (3 warnings)** — eslint lints `coverage/*.js` (gitignored build output). Add `coverage/` to the flat-config ignores array in `frontend/eslint.config.mjs` (next to the existing ignores, e.g. `.next`). Do NOT `--fix` those files.

**2b. Named default export (1)** — `frontend/postcss.config.mjs:1`: assign the object to `const config`, `export default config`.

**2c. Accessibility alt-text (4)** — real a11y gaps, fix properly, no disables:
- `src/app/cms/dashboard/files/new/page.tsx:34` — add `alt` derived from the file name being previewed.
- `src/components/cms/file-grid.tsx:156` — `alt={item.original_name ?? item.title ?? 'media thumbnail'}` (match the shape used in that component's types).
- `src/components/cms/file-header.tsx:38` — `alt={...name field... ?? 'media preview'}`.
- `src/components/cms/media-library-browser.tsx:40` — same pattern from its file model.
Read each site; use a meaningful existing field, empty string only if genuinely decorative.

**2d. Internal navigation (2)** — replace `window.location.href = ...`:
- `src/app/cms/dashboard/layout.tsx:234` — client component: `useRouter()` + `router.push(...)` (router likely already imported in that file).
- `src/app/maintenance/page.tsx:101` — client event handler: same `useRouter().push()` treatment.

**2e. Hook deps (4)** — fix, don't disable:
- `src/app/cms/dashboard/menus/page.tsx:46` — wrap the `menus` initializer in `useMemo` as the message suggests.
- `src/app/cms/login/page.tsx:58` — add `redirect` to the dep array.
- `src/components/cms/media-library-browser.tsx:93` — wrap `fetchFiles` in `useCallback` (deps: its inputs) then add to the effect deps; guard against fetch loops if the effect refires.
- `src/components/cms/wp-editor/use-wp-editor-document.ts:129` — remove the unnecessary `loadingKey` dep.

**2f. `<img>` rule scoping (10)** — admin UI renders backend-served media; `next/image` optimization is unnecessary there. In `frontend/eslint.config.mjs` add a config block scoping the rule off for admin code:

```js
  {
    files: ["src/app/cms/**", "src/components/cms/**"],
    rules: { "@next/next/no-img-element": "off" },
  },
```

That covers 9 of 10 (login:82, file-grid:227, file-preview:65, gallery-editor:391, trash-card:131, application-editor:314, collection-add-media-dialog:97, collection-media-grid-item:31, wp-editor image-settings:130). The last one is public: `src/components/public/listing.tsx:215` — read it; if the src is a same-origin storage URL reachable by `next/image`, convert to `next/image` with width/height or fill; otherwise `// eslint-disable-next-line @next/next/no-img-element -- <reason>`.

- [ ] **Step 1: Apply 2a-2f**, reading each file before editing.
- [ ] **Step 2: Verify**

Run: `cd frontend && bun run lint`
Expected: **0 errors, 0 warnings**.
- [ ] **Step 3: Verify behavior unchanged**

Run: `bun run test && bun run typecheck`
Expected: PASS, PASS.
- [ ] **Step 4: Commit**

```bash
git add frontend
git commit -m "fix(frontend): zero-warning lint — a11y alts, router nav, hook deps, scoped img rule"
```

---

### Task 3: Stop next-env.d.ts churn

File flips `.next/dev/types` ↔ `.next/types` between `next dev` and `next build`, dirtying the tree (bit this session twice). Both variants are CI-green (837b011 ran dev-variant through tsc at frontend.yml:90 successfully). Untrack it; Next regenerates on dev/build.

**Files:**
- Modify: `frontend/.gitignore`, git index

- [ ] **Step 1: Simulate fresh checkout first (safety gate)**

```bash
cd frontend
cp next-env.d.ts /tmp/next-env.bak
rm next-env.d.ts && rm -rf .next
bun run typecheck
```
Expected: PASS without the file (tsconfig `include` globs tolerate absence). If FAIL → STOP, use fallback: keep tracked, commit the build variant, document the flip in AGENTS.md instead.

- [ ] **Step 2: Untrack**

```bash
echo "next-env.d.ts" >> frontend/.gitignore
git rm --cached frontend/next-env.d.ts
cp /tmp/next-env.bak frontend/next-env.d.ts   # restore for local tooling
```

- [ ] **Step 3: Verify full frontend gates**

Run: `bun run typecheck && bun run test && bun run build:validation`
Expected: all PASS (`build:validation` regenerates the file; `git status` shows it ignored, tree stays clean).
- [ ] **Step 4: Commit**

```bash
git add frontend/.gitignore
git commit -m "chore(frontend): untrack generated next-env.d.ts — ends dev/build flip churn"
```

---

### Task 4: Posts composite index

Public listing (`Public/PostController.php:40`) filters `(post_type, status)` then `latest('published_at')`. Existing index `(post_type, status)` leaves the sort uncovered (filesort). New composite covers filter+sort; the old one becomes a redundant prefix — drop it.

**Files:**
- Create: `backend/database/migrations/2026_08_21_000001_add_published_at_to_posts_post_type_status_index.php`

- [ ] **Step 1: Write the migration**

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->index(['post_type', 'status', 'published_at'], 'posts_type_status_published_idx');
            $table->dropIndex('posts_post_type_status_index');
        });
    }

    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->index(['post_type', 'status']);
            $table->dropIndex('posts_type_status_published_idx');
        });
    }
};
```

- [ ] **Step 2: Verify default index name**

Run: `grep -n 'post_type.*status' backend/database/migrations/2026_03_13_015940_create_posts_table.php`
The original `$table->index(['post_type', 'status'])` gets Laravel's default name `posts_post_type_status_index` — confirm the drop matches (SQLite honors named drops in Laravel 11+). If migration fails on name, adjust to the actual index name from the error.

- [ ] **Step 3: Run suite**

Run: `cd backend && php artisan test --filter=PostTest` then `composer test`
Expected: PASS (phpunit runs migrations on in-memory SQLite).

- [ ] **Step 4: Commit**

```bash
git add backend/database/migrations/2026_08_21_000001_add_published_at_to_posts_post_type_status_index.php
git commit -m "perf(db): cover public post listing sort with composite index"
```

`ponytail:` no EXPLAIN asserted in CI — table is small (district-court CMS); verify with `EXPLAIN` on prod MySQL once after deploy, drop the index if the planner ignores it.

---

### Task 5: ADR-003 — CSP unsafe-inline re-acceptance

Operator chose formal re-acceptance over nonce implementation (2026-08-21).

**Files:**
- Create: `docs/adr-003-csp-unsafe-inline.md`
- Modify: `frontend/next.config.ts` (replace the TODO comment at ~lines 37-39)

- [ ] **Step 1: Write the ADR**

```markdown
# ADR-003: CSP `script-src 'unsafe-inline'` Re-acceptance

**Date:** 2026-08-21
**Status:** Accepted — re-accepted with re-open trigger.

## Context

AUD-07 (audit-2026-08-09) flagged `unsafe-inline` in `script-src`. Removing it
requires nonce/hash policy and ejecting Next.js inline bootstrap scripts —
moderate, framework-fighting work. Content HTML is sanitized server-side by
`mews/purifier` before storage, and exploiting inline-script execution needs a
separate injection primitive that CSP would only partially mitigate.

## Decision

Re-accept `unsafe-inline` for scripts and styles. All other CSP directives
remain strict (self, pinned fonts/YouTube frames).

**Re-open trigger:** any stored-XSS finding, or a Next.js release making
nonce-based policies first-class for app-router inline scripts.

## Consequences

- No nonce infrastructure to maintain on shared cPanel hosting.
- CSP regresses to defense-in-depth only for script injection; purifier +
  output escaping remain the primary controls.
```

- [ ] **Step 2: Point the code comment at the ADR**

In `frontend/next.config.ts`, replace the three-line `TODO(audit-2026-08-09)` comment above the `script-src` line with:

```ts
    // 'unsafe-inline' re-accepted per docs/adr-003-csp-unsafe-inline.md
    // (re-open trigger: stored-XSS finding or first-class nonce support).
```

- [ ] **Step 3: Commit**

```bash
git add docs/adr-003-csp-unsafe-inline.md frontend/next.config.ts
git commit -m "docs(adr-003): re-accept CSP unsafe-inline with re-open trigger"
```

---

### Task 6: Full verification gate

- [ ] **Step 1:** `cd backend && composer test` — PASS.
- [ ] **Step 2:** `cd frontend && bun run lint && bun run typecheck && bun run test && bun run build:validation` — all PASS, lint **0 warnings**.
- [ ] **Step 3:** `git status --short` — clean (run `next dev` once and confirm `next-env.d.ts` stays ignored if you want belt-and-braces).
- [ ] **Step 4:** Archive this plan: `mkdir -p docs/archive/2026-08-21 && mv plan-improvements-2026-08-21.md docs/archive/2026-08-21/ && git add docs/archive/2026-08-21/plan-improvements-2026-08-21.md && git commit -m "docs: archive improvements plan"`

---

## Skipped deliberately

- **WordPress importer removal** — operator excluded (asked twice, 2026-08-21).
- **CSP nonce** — rejected by operator; ADR-003 records re-acceptance.
- **Updater changes** — sealed per ADR-001, LOC-ratcheted already.
- **AUD-01 secret rotation** — operator-only action, still open.
