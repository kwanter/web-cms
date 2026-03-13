# Homepage Topbar Tagline Layout Plan

Target file: `web-cms-design`  
Primary artboards: `Homepage - Public` (`DE-0`) and `Homepage - Public (Sticky State)` (`QS-0`)

## Objective

Refine top header layout with this exact rule:

- Tagline must be at the very top of the website, aligned left
- Telephone and email must be moved to the right side of that top row

## Phase 1 - Baseline Check

- [x] Audit current top row content and alignment on `DE-0`
- [x] Confirm tagline currently in branding row and prepare move to topmost strip
- [x] Capture baseline screenshot before edits

## Phase 2 - Layout Refinement (Default State)

- [x] Update topmost utility strip on `DE-0`:
  - left side: tagline text
  - right side: telephone and email
- [x] Remove duplicated tagline from branding row (keep title + logo there)
- [x] Keep social links if present, but do not displace the required left/right rule (social links deprioritized to satisfy strict left/right request)
- [x] Ensure spacing and alignment remain clean at 1440 width

## Phase 3 - Sticky State Consistency

- [x] Apply same top-row information hierarchy to `QS-0` where relevant
- [x] If utility strip is intentionally collapsed in sticky variant, ensure design note clearly states:
  - default state has tagline left, tel/email right
  - sticky state behavior is a compact transformation of that default

## Phase 4 - QA + Evidence

- [x] Capture final screenshot of `DE-0` showing tagline left and tel/email right in top row
- [x] Capture final screenshot of `QS-0` to confirm consistency/design intent
- [x] Record decisions and rationale in `.sisyphus/notepads/homepage-topbar-tagline-layout-plan/`

## Completion Criteria

- [x] Topmost row on homepage shows tagline on the left and telephone/email on the right
- [x] Tagline is no longer duplicated in lower branding row
- [x] Sticky variant remains consistent with the new top-row information rule
- [x] Evidence notes are recorded and ready for review
