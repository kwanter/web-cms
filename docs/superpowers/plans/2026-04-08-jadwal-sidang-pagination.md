# Jadwal Sidang — Pagination + Smaller Font

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development

**Goal:** Add pagination controls to `/jadwal-sidang` so users can browse all schedules, and reduce font sizes for a cleaner, more compact look.

**Issues:**
1. All jadwal shown on 1 page — API supports pagination but frontend doesn't show page controls
2. Font too big — `schedule-card__case-number` is `0.875rem` (14px), should be `0.8125rem` (13px) for compact look
3. Room data cutoff — need to verify courtroom always shows

**Architecture:** Add pagination metadata to `ScheduleScreenData`, update mapper to include it, add pagination controls to `ScheduleScreen`. Reduce font sizes in CSS.

**Tech Stack:** Next.js + React 19, pure CSS

---

## Current State

- `getJadwalSidang()` in `cms-client.ts` already accepts `page` param and returns `{ data: ApiSippSchedule[], meta: { current_page, last_page, total } }`
- `mapScheduleScreenData()` returns `ScheduleScreenData { items: SippScheduleItem[] }` — no pagination info
- `ScheduleScreen` uses `<ScheduleCardList items={data.items} />` — no pagination controls
- CSS: `schedule-card__case-number` font size is `0.875rem`

---

## File Structure

- **`frontend/src/lib/cms-types.ts`** — Add pagination fields to `ScheduleScreenData`
- **`frontend/src/lib/cms-mappers.ts`** — Include pagination data in `mapScheduleScreenData()` return
- **`frontend/src/components/public-pages.tsx`** — Add `Pagination` component + use it in `ScheduleScreen`
- **`frontend/src/app/globals.css`** — Reduce case number font size

---

## Tasks

### Task 1: Add pagination fields to `ScheduleScreenData` type

**Files:**
- Modify: `frontend/src/lib/cms-types.ts` (lines 190-198)

- [ ] **Step 1: Update `ScheduleScreenData` type**

Replace the current type definition with pagination fields:

```typescript
export type ScheduleScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  date: string;
  keyword: string;
  hasFilters: boolean;
  items: SippScheduleItem[];
  pagination: {
    currentPage: number;
    lastPage: number;
    perPage: number;
    total: number;
  } | null;
};
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/lib/cms-types.ts
git commit -m "feat: add pagination fields to ScheduleScreenData type"
```

---

### Task 2: Update `mapScheduleScreenData` to include pagination

**Files:**
- Modify: `frontend/src/lib/cms-mappers.ts` (around line 660-682)

- [ ] **Step 1: Update `mapScheduleScreenData` function signature and return**

Find the current `mapScheduleScreenData` function and update its return:

```typescript
export function mapScheduleScreenData(
  schedules: ApiSippSchedule[],
  filters: { date?: string; keyword?: string },
  meta?: { current_page?: number; last_page?: number; per_page?: number; total?: number },
): ScheduleScreenData {
  const date = filters.date ?? "";
  const keyword = filters.keyword ?? "";

  return {
    breadcrumb: "Beranda / Jadwal Sidang",
    title: "Pencarian jadwal sidang",
    description: "Data jadwal sidang terbaru yang disinkronkan dari SIPP PN Tanah Grogot.",
    date,
    keyword,
    hasFilters: date.trim().length > 0 || keyword.trim().length > 0,
    items: schedules.map((item) => ({
      case_number: item.case_number,
      agenda: item.agenda ?? "-",
      hearing_date: item.hearing_date ?? "",
      hearing_time: item.hearing_time ?? null,
      courtroom: item.courtroom ?? null,
      parties_summary: item.parties_summary ?? null,
    })),
    pagination: meta ? {
      currentPage: meta.current_page ?? 1,
      lastPage: meta.last_page ?? 1,
      perPage: meta.per_page ?? 20,
      total: meta.total ?? 0,
    } : null,
  };
}
```

- [ ] **Step 2: Update the page component to pass meta to mapper**

In `frontend/src/app/(public)/jadwal-sidang/page.tsx`, update the mapper call:

```tsx
return (
  <ScheduleScreen
    data={mapScheduleScreenData(
      schedules.data,
      { date, keyword },
      schedules.meta
    )}
  />
);
```

- [ ] **Step 3: Verify**

```bash
cd frontend && bunx tsc --noEmit
```
Expected: 0 errors

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/cms-mappers.ts frontend/src/app/\(public\)/jadwal-sidang/page.tsx
git commit -m "feat: pass pagination meta to schedule screen mapper"
```

---

### Task 3: Add pagination controls to `ScheduleScreen`

**Files:**
- Modify: `frontend/src/components/public-pages.tsx` (add `Pagination` component + update `ScheduleScreen`)

- [ ] **Step 1: Add `Pagination` component after `ScheduleCardList`**

```tsx
function Pagination({
  currentPage,
  lastPage,
}: {
  currentPage: number;
  lastPage: number;
}) {
  if (lastPage <= 1) return null;

  const params = new URLSearchParams();
  // Preserve existing search params
  if (currentPage > 1) params.set("page", String(currentPage - 1));

  return (
    <div className="schedule-pagination">
      <span className="schedule-pagination__info">
        Halaman {currentPage} dari {lastPage}
      </span>
      <div className="schedule-pagination__controls">
        {currentPage > 1 && (
          <a
            href={`/jadwal-sidang${params.toString() ? "?" + params.toString() : ""}`}
            className="schedule-pagination__btn"
          >
            ← Sebelumnya
          </a>
        )}
        {currentPage < lastPage && (
          <a
            href={`/jadwal-sidang?page=${currentPage + 1}`}
            className="schedule-pagination__btn"
          >
            Berikutnya →
          </a>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Update `ScheduleScreen` to render pagination**

Find the `ScheduleScreen` function in `public-pages.tsx` (around line 580). After `<ScheduleCardList items={data.items} />`, add:

```tsx
{data.items.length > 0 ? (
  <>
    <ScheduleCardList items={data.items} />
    {data.pagination && (
      <Pagination
        currentPage={data.pagination.currentPage}
        lastPage={data.pagination.lastPage}
      />
    )}
  </>
) : (
```

And update the closing:
```tsx
)}
```

Also remove the old inline conditional — replace the entire `{data.items.length > 0 ? (<DataRows ...` block with the new version above.

- [ ] **Step 3: Add CSS for pagination**

Add to `globals.css`:

```css
/* Pagination */
.schedule-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 0;
  margin-top: 0.5rem;
}
.schedule-pagination__info {
  font-size: 0.8125rem;
  color: var(--muted, #765947);
}
.schedule-pagination__controls {
  display: flex;
  gap: 0.5rem;
}
.schedule-pagination__btn {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--brand-main, #8d1f16);
  text-decoration: none;
  padding: 0.375rem 0.875rem;
  border: 1px solid var(--brand-main, #8d1f16);
  border-radius: 8px;
  transition: background-color 0.15s ease;
}
.schedule-pagination__btn:hover {
  background-color: var(--brand-main, #8d1f16);
  color: white;
}
```

- [ ] **Step 4: Verify**

```bash
cd frontend && bunx tsc --noEmit && bun run test
```
Expected: 0 errors, 16 tests pass

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/public-pages.tsx frontend/src/app/globals.css
git commit -m "feat: add pagination controls to jadwal sidang page"
```

---

### Task 4: Reduce font sizes for cleaner look

**Files:**
- Modify: `frontend/src/app/globals.css` (lines ~1036-1070)

- [ ] **Step 1: Reduce all schedule card font sizes**

Replace the schedule card font size rules:

```css
.schedule-card__case-number {
  font-size: 0.8125rem;
  font-weight: 700;
  color: var(--text, #362722);
  line-height: 1.3;
}

.schedule-card__label {
  font-size: 0.625rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--muted, #765947);
}

.schedule-card__agenda-text {
  font-size: 0.8125rem;
  color: var(--text, #362722);
  line-height: 1.4;
  margin: 0;
}

.schedule-card__date {
  font-size: 0.8125rem;
  font-weight: 700;
  color: var(--brand-main, #8d1f16);
  line-height: 1.3;
}

.schedule-card__room {
  font-size: 0.6875rem;
  color: var(--muted, #765947);
}
```

Key changes:
- `schedule-card__case-number`: `0.875rem` → `0.8125rem` (14px → 13px)
- `schedule-card__label`: `0.6875rem` → `0.625rem` (11px → 10px) — more compact labels
- `schedule-card__agenda-text`: `0.875rem` → `0.8125rem`
- `schedule-card__date`: `0.875rem` → `0.8125rem`
- Also reduce card padding: `1rem 1.125rem` → `0.875rem 1rem`

- [ ] **Step 2: Commit**

```bash
git add frontend/src/app/globals.css
git commit -m "style: reduce schedule card font sizes for cleaner look"
```

---

## Progress

- [ ] Task 1: Add pagination fields to `ScheduleScreenData` type
- [ ] Task 2: Update `mapScheduleScreenData` to include pagination metadata
- [ ] Task 3: Add `Pagination` component + use in `ScheduleScreen`
- [ ] Task 4: Reduce font sizes in CSS (0.875rem → 0.8125rem for case number, labels)

---

## Verification

After all tasks:
1. `bun run test` — 16 tests pass
2. `bun run build` — no build errors
3. `/jadwal-sidang` shows "Halaman X dari Y" and Prev/Next buttons when more than 1 page
4. Schedule cards look compact — small but readable fonts

---

## Out of Scope

- Homepage sidebar (5-item limit stays, no pagination there)
- Backend changes (API already supports pagination)
- Adding page number buttons (1, 2, 3...) — just Prev/Next is enough for court schedule