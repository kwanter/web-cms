# Jadwal Sidang — Fix Sorting + Make Pagination Visible

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development

**Goal:** Fix two problems the user flagged:
1. Homepage shows old dates first (March 13/14 before April 7) — homepage must show TODAY's items first
2. Pagination not visible on `/jadwal-sidang` — add total count and improve visibility

**Root Causes:**
1. **Wrong sort on homepage:** `mapHomeScreenData` gets all SIPP items from the homepage API which returns them in ASC order (oldest first). Homepage should show MOST RECENT first (today's items at top).
2. **Pagination invisible:** No total count shown above results, user doesn't know more pages exist. Need "X jadwal sidang" count + better pagination placement.

**Architecture:** Sort homepage schedule items by date desc, add "X jadwal sidang" count to ScheduleScreen results header, ensure pagination controls are prominent.

**Tech Stack:** Next.js + React 19, pure CSS

---

## Verification of Current State

Before planning, verify actual data:
- API `/api/v1/public/homepage` → `integrations.sipp_items`: 5 items, sorted ASC by `hearing_date`
- API `/api/v1/public/jadwal-sidang` → 36 items, 12 per page, 3 pages. First page shows March items, page 3 shows latest.
- `ScheduleScreen` currently renders: card list + pagination only if `data.pagination` + `lastPage > 1`.

---

## File Structure

- **`frontend/src/lib/cms-mappers.ts`** — Sort `scheduleItems` by `hearing_date` DESC in `mapHomeScreenData`
- **`frontend/src/components/public-pages.tsx`** — Add results count header + improve pagination visibility in `ScheduleScreen`
- **`frontend/src/app/globals.css`** — Add styles for results count

---

## Tasks

### Task 1: Sort homepage schedule items by date descending (today first)

**Files:**
- Modify: `frontend/src/lib/cms-mappers.ts` (around line 470)

- [ ] **Step 1: Sort scheduleItems by hearing_date descending**

Find the `scheduleItems` mapping in `mapHomeScreenData` and add a `.sort()` before `.map()`:

```typescript
scheduleItems: (homepage?.integrations?.sipp_items ?? [])
  .slice()  // don't mutate original array
  .sort((a, b) => (a.hearing_date ?? "") > (b.hearing_date ?? "") ? 1 : -1)
  .map((item: ApiSippSchedule): SippScheduleItem => ({
    case_number: item.case_number,
    agenda: item.agenda ?? "-",
    hearing_date: item.hearing_date ?? "",
    hearing_time: item.hearing_time ?? null,
    courtroom: item.courtroom ?? null,
    parties_summary: item.parties_summary ?? null,
  })),
```

The sort ensures today's items (2026-04-07) appear before older items (2026-03-13).

- [ ] **Step 2: Verify**

```bash
cd frontend && bunx tsc --noEmit
```
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/cms-mappers.ts
git commit -m "fix: sort homepage schedule items by date descending (today first)"
```

---

### Task 2: Add results count + improve pagination visibility on `/jadwal-sidang`

**Files:**
- Modify: `frontend/src/components/public-pages.tsx` — Update `ScheduleScreen` to show count
- Modify: `frontend/src/app/globals.css` — Add count style

- [ ] **Step 1: Add results count above the schedule list in `ScheduleScreen`**

Find the "Hasil integrasi SIPP" `SurfaceCard` (around line 654). Replace the content:

```tsx
<SurfaceCard title="Hasil integrasi SIPP">
  {data.items.length > 0 ? (
    <>
      <div className="schedule-results-header">
        {data.pagination ? (
          <span className="schedule-results-count">
            {data.pagination.total} jadwal sidang
          </span>
        ) : (
          <span className="schedule-results-count">
            {data.items.length} jadwal sidang
          </span>
        )}
      </div>
      <ScheduleCardList items={data.items} />
      {data.pagination && (
        <Pagination
          currentPage={data.pagination.currentPage}
          lastPage={data.pagination.lastPage}
        />
      )}
    </>
  ) : (
    <div className="embed-placeholder">
      <p>
        {data.hasFilters
          ? "Tidak ada jadwal sidang yang cocok dengan filter saat ini."
          : "Belum ada jadwal sidang tersinkron untuk ditampilkan."}
      </p>
    </div>
  )}
</SurfaceCard>
```

- [ ] **Step 2: Add CSS for results count**

In `globals.css`, add after the `.schedule-empty` styles (around line 1072):

```css
/* Results count header */
.schedule-results-header {
  display: flex;
  align-items: center;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--line, rgba(115, 74, 45, 0.08));
  margin-bottom: 0.75rem;
}
.schedule-results-count {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--muted, #765947);
}
```

- [ ] **Step 3: Verify**

```bash
cd frontend && bunx tsc --noEmit && bun run test
```
Expected: 0 errors, 16 tests pass

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/public-pages.tsx frontend/src/app/globals.css
git commit -m "feat: show total count in jadwal sidang results header"
```

---

## Progress

- [ ] Task 1: Sort homepage schedule items by date (today first)
- [ ] Task 2: Add results count + improve pagination visibility

---

## Verification

After all tasks:
1. Homepage "Jadwal Sidang Terkini" shows April 7 items before March items
2. `/jadwal-sidang` shows "36 jadwal sidang" count above results
3. Pagination controls visible below list
4. `bun run test` — 16 tests pass

---

## Out of Scope

- Backend changes (API already correct)
- Homepage pagination (5-item limit stays)
- Adding page number buttons (1, 2, 3) — Prev/Next is sufficient