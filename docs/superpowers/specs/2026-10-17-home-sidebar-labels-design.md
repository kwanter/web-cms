# Homepage Sidebar Label Cleanup — Design

**Status:** Approved for design; awaiting document review  
**Date:** 2026-10-17

## Goal

Remove redundant post-category suffixes from the homepage Sidebar's Ucapan and
Prestasi cards, and use respondent-focused wording for survey counts.

## User-visible behavior

- Ucapan and Prestasi card metadata keeps its date and any author text, but does
  not show the trailing `Ucapan` or `Prestasi` category label.
- Survey counts say `50 responden` instead of `50 mengisi`.
- Sidebar section headings, survey gender counts, education breakdown, links,
  and all other pages remain unchanged.

## Scope and implementation

The change belongs in `frontend/src/components/public/home-widgets.tsx`.
`mapPostMeta` in `frontend/src/lib/cms-mappers/shared.ts` is shared by other
public pages, so its global output must not change. Strip only the known trailing
category label when rendering the Ucapan and Prestasi Sidebar cards. Change only
the survey count copy from `mengisi` to `responden`.

## Alternatives considered

1. **Recommended — Sidebar-only presentation change.** Remove the known category
   suffix in the two Sidebar widgets. Other pages keep their existing metadata.
2. **Change shared `mapPostMeta`.** This could remove categories everywhere, but
   exceeds the request and changes public listings/details.
3. **Keep current text.** No implementation risk, but does not meet the request.

## Verification

Add focused component tests proving that Ucapan/Prestasi cards omit their
category suffixes while retaining dates and that survey counts render
`responden`. Run the focused Vitest test, then frontend tests, typecheck, and
lint as appropriate.

## Acceptance criteria

- Given an Ucapan Sidebar item whose metadata ends in `Ucapan`, the card shows
  its non-category metadata and not the `Ucapan` suffix.
- Given a Prestasi Sidebar item whose metadata ends in `Prestasi`, the card shows
  its non-category metadata and not the `Prestasi` suffix.
- Given a survey with 50 respondents, the Sidebar displays `50 responden`.
- Section headings and the rest of the survey demographics remain unchanged.
