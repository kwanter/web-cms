# Plan: Section-shaped homepage payload (architecture candidate #6)

Date: 2026-09-15 · Design settled via grilling (all recommended + full-mirror sections, survey typed-fields kept separate as candidate #4)

## Objective

Give the homepage payload section-shaped structure at BOTH ends of the wire without changing
the wire itself. Each section becomes independently testable; a section change stops being an
edit inside one 144-line god function (frontend) / 70-line array literal (backend).

## Settled decisions

- Two commits, independently revertible: frontend mapper split first, backend builders second.
- Backend: section builders are methods INSIDE `HomepageService` (public, for per-section tests);
  no new classes. `make()` stays the composed entry.
- Frontend: one new `cms-mappers/home-sections.ts`; `home.ts` becomes composition (~60 ln).
- Cache semantics untouched: single composed entry per controller (`cachePublicly`), TTL, keys.
- Sections (8): hero+apps, topic tabs, statistics, gallery, sidebar slides, integrations,
  surveys, maklumat cards. Settings/navigation/ketuaGreeting stay inline in composition.
- Survey typed-fields change (score string round-trip) is NOT in scope — candidate #4, separate.
- `HomepagePayloadShapeTest` stays green and untouched (wire pin).
- Seed `CONTEXT.md` with the section vocabulary (first terms; file created lazily).

## Verification

- Backend: pint, phpstan (--memory-limit=1G), `php artisan test --filter="Homepage"` green.
- Frontend: typecheck, vitest full suite, lint.
- CI green on both workflows.

## Risks

- Wire drift during refactor → mitigated by the shape test + new per-section tests asserting
  the same fragments `make()` produced before.
- `mapSurveySidebar` moves file → barrel re-export keeps `@/lib/cms-mappers` imports stable
  (create-post-detail-page imports it).

## Rollback

Revert the two commits. No schema, no wire, no cache change.
