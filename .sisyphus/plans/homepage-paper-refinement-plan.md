# Homepage Paper Refinement Plan

Target file: `web-cms-design`  
Primary artboard: `Homepage - Public` (`DE-0`)

## Objective

Refine the homepage design in Paper so it matches institutional court-site patterns, with these mandatory updates:

- Change title text from `Portal Informasi PN Tanah Grogot` to `Pengadilan Negeri Tanah Grogot`
- Use official PN Tanah Grogot logo
- Make the main menu sticky behavior clear in the design
- Place tagline in the top header area
- Align visual/header structure with references: `pn-cibinong.go.id` and `pn-karawang.go.id`

## Phase 1 - Baseline and Contract Lock

- [x] Audit current `Homepage - Public` artboard structure (header rows, title, menu, tagline placement)
- [x] Capture baseline screenshot evidence for current homepage layout
- [x] Extract actionable header/navigation cues from PN Cibinong and PN Karawang (utility bar, branding row, nav hierarchy)
- [x] Lock refinement contract for this screen:
  - brand title exact string
  - official logo usage
  - top-header tagline placement
  - sticky menu behavior representation in Paper

## Phase 2 - Homepage Header Refinement (Paper)

- [x] Refactor homepage header into 3 clear layers:
  - utility/top strip
  - branding row (logo + court name + tagline)
  - navigation row
- [x] Replace all old title instances with `Pengadilan Negeri Tanah Grogot`
- [x] Insert and align official PN logo in branding row (desktop-safe proportions)
- [x] Move tagline into the top header zone (not in hero/content cards)
- [x] Refine navigation row for sticky behavior readiness (fixed visual hierarchy and spacing)
- [x] Create sticky-state design variant in Paper (duplicate/variant frame showing compact scrolled header)

## Phase 3 - Visual QA and Consistency

- [x] Verify desktop layout consistency (1440 width) with no overlaps in header rows
- [x] Verify mobile readability intent by creating a simplified mobile header variant or note
- [x] Ensure menu labels and alignment remain clear after sticky-state refinement
- [x] Compare final header treatment against reference patterns and document alignment decisions
- [x] Capture final screenshots for:
  - default homepage header state
  - sticky/compact header state

## Completion Criteria

- [x] `Homepage - Public` in `web-cms-design` reflects all 4 mandatory user requests
- [x] Sticky menu behavior is represented with a clear design state (default + sticky)
- [x] Tagline is in top header and title/logo are institutionally correct
- [x] Evidence screenshots and rationale notes are recorded in `.sisyphus/notepads/homepage-paper-refinement-plan/`
