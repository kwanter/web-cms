# Slider and Profile Presentation Implementation Plan

**Goal:** Improve slide editing and profile presentation without changing API contracts.

**Architecture:** Reorganize existing CMS controls using responsive layout classes.
Reuse the profile editor and preserve uploaded files; crop only in CSS. Add an
explicit edit link using the existing profile edit route.

**Tech stack:** Next.js, React, TypeScript, Tailwind CSS, Vitest.

## Slice 1: Profile editing

- [ ] Add a test in `frontend/src/app/cms/dashboard/personnel-profiles/page.test.tsx`
  asserting that each profile has a visible Edit link with its own edit URL.
  Run `npm test -- src/app/cms/dashboard/personnel-profiles/page.test.tsx` and
  confirm the new assertion fails.
- [ ] In `frontend/src/app/cms/dashboard/personnel-profiles/page.tsx`, add an
  Edit link beside Delete using the existing route. Run the same test and verify
  both actions remain available.

## Slice 2: Portrait photos

- [ ] Add tests in `frontend/src/components/cms/personnel-profile-editor.test.tsx`
  and `frontend/src/components/public/personnel-profiles-widget.test.tsx` for
  preview and public image presentation, including both profile categories.
  Run each focused test and confirm the new assertions fail.
- [ ] In `frontend/src/components/cms/personnel-profile-editor.tsx` and the
  existing personnel photo CSS in `frontend/src/app/globals.css`, apply a
  centered 3:4 frame with cover cropping. Keep uploads and file bytes unchanged.
  Run both focused suites and confirm they pass.

## Slice 3: Slide editor layout

- [ ] Add a layout test in `frontend/src/components/cms/homepage-slide-editor.test.tsx`
  for distinct content, image, and publishing sections. Run the focused suite
  and confirm the new assertions fail.
- [ ] In `frontend/src/components/cms/homepage-slide-editor.tsx`, group existing
  controls into two desktop columns that stack on mobile. Keep labels, errors,
  media picker, form values, and request payloads unchanged. Re-run the focused
  suite and verify the creation and editing cases still pass.

## Final verification

- [ ] Run frontend tests, `npm run typecheck`, `npm run lint`, and
  `npm run build:validation` from `frontend/`.
- [ ] Inspect the slider editor and profile photos at desktop and mobile widths,
  including keyboard access and validation errors.
- [ ] Review the diff and preserve pre-existing unrelated work. Do not deploy or
  push without separate authorization.
