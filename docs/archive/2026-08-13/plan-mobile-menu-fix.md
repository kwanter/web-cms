Plan: Fix broken mobile menu display (duplicate CSS cascade)

Objective
Mobile menu renders broken on phone screens (screenshot 1179x2556): it shows
as a narrow light-themed right-side drawer instead of the intended full-width
dark-red dropdown anchored below the header. Restore the intended Block A
rendering so the menu matches the rest of the brand.

Root Cause
`frontend/src/app/globals.css` defines `.site-header__mobile-menu` (and its
backdrop + nested `.nav-link` / `.nav-dropdown` rules) TWICE:

- Block A (lines ~1236-1622): scoped under `@media (max-width: 768px)`.
  Full-width dropdown, `position: absolute; top: 100%; left/right: 0`,
  `background: #5a0e0e`, inline-expanded children, gold active indicator.
  Matches the JSX in `public-chrome.tsx` (mobile drawer lines 485-514) and
  the dark header brand palette.

- Block B (lines ~7442-7495): NOT scoped to any media query -> applies at
  ALL widths. Right-side slide-in drawer, `position: fixed; right: 0;
  width: min(320px, 85vw)`, `background: var(--surface)` (cream #f6f1eb),
  and `.nav-link::after { display: none }` that hides the active indicator.

CSS cascade: later declarations win at equal specificity. Block B is later
AND unscoped, so it overrides Block A for every property it declares
(position, width, background, font-size, padding, ::after indicator).
Result = half-width light drawer layered over a layout built for the
full-width dark dropdown. This is exactly the broken state in the screenshot.

Also orphaned: `.nav-link { padding: 8px 12px }` + `.nav-link::after { ... }`
at ~7420-7440 (unscoped) -> overrides desktop `.nav-link` (line 1060) and
adds a global hover underline Block A does not expect.

Affected Areas
- `frontend/src/app/globals.css` only. No JSX changes — `public-chrome.tsx`
  already targets Block A's design.

Steps
1. Confirm Block A is the intended design (cross-check mobile drawer JSX
   public-chrome.tsx:485-514 and the dark header bg at globals.css:1372).
2. Delete Block B: the unscoped `.site-header__mobile-backdrop`,
   `.site-header__mobile-menu`, `@keyframes slideInRight`, and the
   `.site-header__mobile-menu .nav-link*` overrides at ~7442-7495.
3. Delete the orphan unscoped `.nav-link` + `.nav-link::after` block at
   ~7420-7440. (Block A already owns mobile hover/active treatment; if a
   desktop hover underline is actually wanted, it should be re-added next
   to the desktop rules at ~1135, not as an unscoped override. Default =
   delete.)
4. After deletion, `.site-header__mobile-menu` has exactly one definition
   (Block A, scoped to <=768px). Verify with grep.
5. Build + visual check at 375px (mobile) and 768px (tablet breakpoint).

Notes / Constraints
- Block A (dark-red) and Block B (cream) use different themes. They cannot
  coexist — one wins the cascade. Deleting the unscoped Block B is correct
  because the JSX, header background, and the scoped media query all
  assume Block A.
- Block B + the orphan underline were likely added in a later refactor
  that didn't notice the original scoped mobile rules (this matches the
  existing plan-mobile-menu history where "Mobile drawer: full-width
  overlay (works)" was marked complete before the regression).
- No class renames, no JSX edits, no new dependencies.

Verification
- `grep -n "site-header__mobile-menu" frontend/src/app/globals.css` ->
  expect occurrences only inside the `@media (max-width: 768px)` block.
- `bun run lint` and `bun run build` in frontend/.
- Manual / Playwright at 375x812: open hamburger. Expect full-width
  dark-red dropdown under header, gold left-bar on active item, inline
  children with darker bg.
- Repeat at 768x1024 (tablet) — drawer still anchors under header.
- Spot-check desktop (>1024px) to confirm deleting the orphan underline
  did not remove an intended hover effect.

Out of Scope
- Redesigning the mobile menu (only restoring intended Block A behavior).
- Any JSX / component changes.
- CMS dashboard or footer responsive work (covered by the prior redesign).
