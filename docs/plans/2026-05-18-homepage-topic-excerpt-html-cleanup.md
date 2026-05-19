# Homepage Topik Terkini Excerpt + HTML Cleanup Plan

> For Hermes: implement after user approval. Root cause first; do not change backend/API shape unless frontend mapper fix is insufficient.

Goal: Homepage `Topik Terkini` cards show only a short clean excerpt and never display raw HTML tags like `<p>...</p>`.

Architecture: Fix at the frontend mapping boundary so all homepage topic items receive plain-text, length-limited descriptions. Add a small shared text helper inside `frontend/src/lib/cms-mappers.ts`, then keep `HomeTabs` simple. Add focused tests to prevent regression.

Tech Stack: Next.js 16, React 19, TypeScript, Vitest/Testing Library, existing public homepage components.

---

## Root Cause

Observed screenshot: `Topik Terkini` card descriptions display raw `<p>` tags and very long content.

Evidence:
- `frontend/src/lib/cms-mappers.ts:102` has `stripHtml()` but `mapPostListItem()` uses:
  - `description: post.excerpt ?? stripHtml(post.content).slice(0, 160)`
- If `post.excerpt` exists and contains HTML, it bypasses `stripHtml()` and bypasses truncation.
- `HomeTabs` renders `{item.description}` as text, so React correctly escapes tags instead of rendering HTML. The bug is upstream text preparation, not rendering.

Fix point:
- `mapPostListItem()` must sanitize + truncate `post.excerpt` and fallback `post.content` consistently.

---

## Acceptance Criteria

1. Homepage `Topik Terkini` descriptions:
   - no raw HTML tags.
   - no HTML entities left visible where common (`&nbsp;`, `&amp;`, etc.).
   - max around 140–180 chars plus ellipsis.
   - use `excerpt` first, fallback to `content`.
2. Existing detail pages still render rich HTML normally.
3. `HomeTabs` layout still uses current visual style.
4. Regression test covers excerpt containing `<p>` tags.
5. Targeted frontend tests pass.
6. Targeted ESLint/build pass.

---

## Task 1: Add focused mapper tests

Objective: prove homepage mapper returns clean truncated plain text.

Files:
- Modify/Create: `frontend/src/lib/cms-mappers.test.ts`

Steps:
1. Find existing mapper tests. If none, create one.
2. Test an API post with:
   - `excerpt: "<p>Pengumuman <strong>PTSP</strong> &amp; pelayanan sangat panjang...</p>"`
   - long enough to exceed truncate limit.
3. Assert mapped homepage latest topic item description:
   - does not contain `<p>` or `<strong>`.
   - contains decoded/sensible text: `Pengumuman PTSP & pelayanan`.
   - length is bounded and ends with `…` for long input.

Command:
```bash
cd frontend
bunx vitest run src/lib/cms-mappers.test.ts
```
Expected first run before fix: fail if current behavior still leaks HTML.

---

## Task 2: Add plain-text excerpt helper

Objective: centralize text cleanup in `cms-mappers.ts`.

File:
- Modify: `frontend/src/lib/cms-mappers.ts`

Implementation:
- Add helper near `stripHtml()`:
  - decode common entities safely without DOM dependency.
  - strip scripts/styles defensively.
  - strip tags.
  - collapse whitespace.
  - truncate at word boundary.
- Suggested API:
```ts
function toPlainExcerpt(primary: string | null | undefined, fallback?: string | null, maxLength = 160) {
  const source = primary?.trim() ? primary : fallback;
  const text = stripHtml(source)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;
  const clipped = text.slice(0, maxLength).replace(/\s+\S*$/, "").trim();
  return `${clipped || text.slice(0, maxLength).trim()}…`;
}
```
- Improve `stripHtml()` to remove script/style blocks first if needed.

---

## Task 3: Wire helper into post list mapping

Objective: fix homepage topics and other list cards using post mapping.

File:
- Modify: `frontend/src/lib/cms-mappers.ts`

Change:
```ts
// before
post.excerpt ?? stripHtml(post.content).slice(0, 160)

// after
toPlainExcerpt(post.excerpt, post.content, 160)
```

Optional: use same helper for `mapMaklumatCard()` description if HTML can appear there, but do not alter rich detail `bodyHtml` rendering.

---

## Task 4: Add/adjust component regression test

Objective: prove `HomeTabs` displays clean text and not full content.

File:
- Modify: `frontend/src/components/public-pages.test.tsx` OR `frontend/src/components/home-tabs.test.tsx`

Approach:
- Component-level test can pass a `description` already cleaned by mapper.
- Prefer mapper test for core bug. Add HomeTabs test only if needed to verify no `dangerouslySetInnerHTML` introduced.

---

## Task 5: Optional CSS clamp safety

Objective: prevent oversized cards if future data arrives too long.

Files:
- Modify: `frontend/src/app/globals.css`

Find `.list-card p` style. Add scoped line clamp if not present:
```css
.list-card p {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
```

Only do this if existing style does not already clamp or if visual remains too tall.

---

## Verification

Run:
```bash
cd frontend
bunx vitest run src/lib/cms-mappers.test.ts src/components/public-pages.test.tsx
bunx eslint "src/lib/cms-mappers.ts" "src/lib/cms-mappers.test.ts" "src/components/home-tabs.tsx" "src/components/public-pages.test.tsx"
bun run build
```

Manual QA:
1. Open homepage.
2. Check `Topik Terkini` cards.
3. Confirm no `<p>`/`</p>`/`<strong>` visible.
4. Confirm excerpts are short, readable, and end with `…` only when clipped.
5. Confirm detail page content still renders HTML/rich content.

---

## Non-Goals

- Do not render raw excerpt HTML inside list cards.
- Do not change backend resource shape unless frontend data proves impossible.
- Do not truncate full article detail pages.
- Do not redesign the whole homepage in this pass.
