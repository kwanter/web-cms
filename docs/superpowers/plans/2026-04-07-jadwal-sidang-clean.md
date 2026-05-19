# Jadwal Sidang — Fix Invalid Date + Clean Redesign

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development

**Goal:** Fix the "Invalid Date" bug and redesign the schedule cards to be clean, simple, and professional — no clutter, no decorative noise, just readable court schedule data.

**Root Causes:**
1. **Invalid Date**: `formatDateId` does `dateStr + "T00:00:00"` which corrupts the already-complete ISO timestamp (`2026-03-13T00:00:00.000000Z` becomes `2026-03-13T00:00:00.000000ZT00:00:00`). Fix: pass timestamp directly to `new Date()` and use `.split('T')[0]` to strip time.
2. **Cluttered design**: Current design has court-red accent bar, gold dots, SVG icons — too busy. User wants clean + simple.

**Architecture:** Fix `formatDateId` first (1 line change), then redesign `ScheduleCard` and CSS for clean minimal aesthetic. Keep same data fields (case number, agenda, date, courtroom) but remove all decorative elements.

**Tech Stack:** Next.js + React 19, pure CSS

---

## File Structure

- **`frontend/src/components/public-pages.tsx`** — Fix `formatDateId`, redesign `ScheduleCard`, update `ScheduleCardList`
- **`frontend/src/app/globals.css`** — Replace busy schedule card CSS with clean minimal CSS

---

## Tasks

### Task 1: Fix `formatDateId` Invalid Date Bug

**Files:**
- Modify: `frontend/src/components/public-pages.tsx` (line ~191)

- [ ] **Step 1: Replace `formatDateId` to handle ISO timestamps correctly**

```tsx
function formatDateId(dateStr: string): string {
  if (!dateStr) return "—";
  // API returns ISO timestamps like "2026-03-13T00:00:00.000000Z"
  // Extract just the date part to avoid timezone/time corruption
  const datePart = dateStr.split("T")[0];
  const d = new Date(datePart + "T00:00:00");
  const dayName = d.toLocaleDateString("id-ID", { weekday: "short" });
  const dateFormatted = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${dayName}, ${dateFormatted}`;
}
```

- [ ] **Step 2: Verify**

Run: `cd frontend && bunx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
cd /Users/macbook/Documents/Developer/php/web-cms
git add frontend/src/components/public-pages.tsx
git commit -m "fix: parse ISO timestamp correctly in formatDateId"
```

---

### Task 2: Clean + Simple Redesign

**Files:**
- Modify: `frontend/src/components/public-pages.tsx` (ScheduleCard + ScheduleCardList, ~lines 203-280)
- Modify: `frontend/src/app/globals.css` (schedule-card CSS, ~lines 998-1100)

**Design Direction — Clean & Simple:**
- **Background:** warm off-white card (`var(--surface-strong)`)
- **Border:** subtle warm border (`var(--line)`)
- **No accent bar, no gold dots, no SVG icons** — remove all decorative noise
- **Labels:** small, muted uppercase text (no colored markers)
- **Case number:** bold, dark, primary text
- **Date:** bold in court-red color
- **Spacing:** generous padding, clear breathing room
- **Border-radius:** moderate (18px) — not too rounded, not sharp
- **Hover:** subtle border color change only (no translate lift)
- **Empty state:** simple centered text

#### New `ScheduleCard` design:

```tsx
function ScheduleCard({ item }: { item: SippScheduleItem }) {
  return (
    <article className="schedule-card">
      <div className="schedule-card__case">
        <span className="schedule-card__label">Nomor Perkara</span>
        <strong className="schedule-card__case-number">{item.case_number}</strong>
      </div>
      <div className="schedule-card__agenda">
        <span className="schedule-card__label">Agenda</span>
        <p className="schedule-card__agenda-text">{item.agenda}</p>
      </div>
      <div className="schedule-card__meta">
        <span className="schedule-card__date">{formatDateId(item.hearing_date)}</span>
        {item.courtroom && (
          <span className="schedule-card__room">{item.courtroom}</span>
        )}
      </div>
    </article>
  );
}
```

#### New `ScheduleCardList` design:

```tsx
function ScheduleCardList({ items }: { items: SippScheduleItem[] }) {
  if (items.length === 0) {
    return (
      <div className="schedule-empty">
        <p>Belum ada jadwal sidang tersinkronkan.</p>
      </div>
    );
  }
  return (
    <div className="schedule-list">
      {items.map((item, i) => (
        <ScheduleCard key={`${item.case_number}-${i}`} item={item} />
      ))}
    </div>
  );
}
```

#### New CSS design:

```css
/* Clean Schedule List */
.schedule-list {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

/* Clean Schedule Card */
.schedule-card {
  display: grid;
  grid-template-columns: 1fr 2fr 1fr;
  gap: 0.75rem;
  padding: 1rem 1.125rem;
  background: var(--surface-strong, #fffaf5);
  border: 1px solid var(--line, rgba(115, 74, 45, 0.12));
  border-radius: 18px;
  align-items: start;
  transition: border-color 0.15s ease;
}

.schedule-card:hover {
  border-color: var(--brand-main, #8d1f16);
}

/* Case number section */
.schedule-card__case {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.schedule-card__label {
  font-size: 0.6875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--muted, #765947);
}
.schedule-card__case-number {
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text, #362722);
  line-height: 1.3;
}

/* Agenda section */
.schedule-card__agenda {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.schedule-card__agenda-text {
  font-size: 0.875rem;
  color: var(--text, #362722);
  line-height: 1.4;
  margin: 0;
}

/* Meta section (date + room) */
.schedule-card__meta {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  text-align: right;
}
.schedule-card__date {
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--brand-main, #8d1f16);
  line-height: 1.3;
}
.schedule-card__room {
  font-size: 0.75rem;
  color: var(--muted, #765947);
}

/* Empty state */
.schedule-empty {
  padding: 2rem;
  text-align: center;
  color: var(--muted, #765947);
  font-size: 0.875rem;
}
.schedule-empty p {
  margin: 0;
}

/* Responsive — single column on mobile */
@media (max-width: 640px) {
  .schedule-card {
    grid-template-columns: 1fr;
    gap: 0.5rem;
  }
  .schedule-card__meta {
    text-align: left;
  }
}
```

- [ ] **Step 1: Replace `ScheduleCard` component**

Find and replace the current `ScheduleCard` function in `public-pages.tsx` with the new clean version above.

- [ ] **Step 2: Replace `ScheduleCardList` component**

Replace the current `ScheduleCardList` with the new clean version (remove SVG empty state).

- [ ] **Step 3: Replace all schedule card CSS**

In `globals.css`, find the `.schedule-list`, `.schedule-card`, and related CSS rules (around lines 997-1090) and replace with the clean CSS above.

- [ ] **Step 4: Verify**

```bash
cd frontend && bunx tsc --noEmit && bun run test
```
Expected: 0 errors, 16 tests pass

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/public-pages.tsx frontend/src/app/globals.css
git commit -m "refactor: clean simple schedule card design"
```

---

## Progress

- [ ] Task 1: Fix invalid date bug (formatDateId)
- [ ] Task 2: Clean + simple redesign (components + CSS)

---

## Verification

After all tasks:
1. `bun run test` — all 16 tests pass
2. `bun run build` — no build errors
3. Homepage shows clean schedule cards with correct dates (e.g., "Sen, 13 Maret 2026")

---

## Out of Scope

- Backend changes
- Adding new data fields to schedule
- Changes to `/jadwal-sidang` full page (same component, will benefit from redesign automatically)