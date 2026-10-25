# SK 127 Public Redesign Implementation Plan

## Approved scope

Implement the user-approved `docs/design/mockup-sk-127.html` visual direction
and the previously approved desktop/mobile wireframes. This is a sequential
single plan on `feature/sk-127-public-redesign`.

Keep Laravel, API wire contracts, signed clients, draft preview, PDF viewing,
translation, ISR and unrelated `ops/sql/` changes intact. Do not copy prototype
stubs, synthetic seals, example data or trimmed mobile information into production.
No deployment is authorized.

## Acceptance criteria

- The public template background is `#9a2109`; reading surfaces stay light.
- Identity and navigation are distinct, with keyboard focus and usable mobile menu.
- Configured service links are visible as a grid, not a rotating single item.
- Home content follows banner, services, maklumat, news, announcements, RSS,
  schedule, media and contact order; supporting information remains reachable.
- News/announcement details share banner/services and reflow supporting content
  below the article on small screens rather than hiding it.
- Existing content, attachment controls, routes and real data are preserved.
- Unknown awards, statistics and service information are never invented.
- Styling is scoped to public surfaces; the CMS admin is unchanged.

## Implementation sequence

### 1. Public frame and service access

- [ ] Add component regression tests proving all configured services are visible,
  internal/external link behavior is retained, and empty input is honest.
- [ ] Run focused tests and record expected RED failures before production edits.
- [ ] Introduce a small shared public banner/service component; reuse existing
  homepage mapping rather than changing API types or adding direct fetches.
- [ ] Align public header, template colors and restrained visual tokens with
  the approved design; retain preview and translation safeguards.
- [ ] Run focused tests, typecheck and lint.

### 2. Home page

- [ ] Add rendering tests for independent news and announcement sections,
  approved section order, service visibility, and empty/missing content.
- [ ] Prove RED, then reorganize `home-screen.tsx` using existing data and widgets.
- [ ] Retain configured personnel, greeting, statistics, achievements and media;
  do not silently discard content absent from the static mockup.
- [ ] Preserve translation provider behavior and preview omissions tested by
  `frontend/src/components/public/home-screen.test.tsx`.
- [ ] Run focused home and mapper tests.

### 3. Detail and listing continuity

- [ ] Add regression tests for shared banner/services on news and announcement
  details, article/attachments, and supporting information after the article.
- [ ] Prove RED and reuse homepage data already fetched by
  `frontend/src/app/(public)/_shared/create-post-detail-page.tsx`.
- [ ] Use local view props where needed; leave `cms-types.ts` API contracts intact.
- [ ] Apply consistent listing surfaces without changing pagination or the
  single-featured-item nonempty invariant.
- [ ] Verify existing PDF, sanitization, translation, preview and route tests.

### 4. Verification and documentation

- [ ] Run `npm run test`, `npm run typecheck`, `npm run lint`,
  `npm run check:client-boundary`, and `npm run build:validation` in `frontend/`.
- [ ] Verify the existing ISR/secret/bundle gates against the resulting build
  where applicable; report unavailable gates accurately.
- [ ] In a running browser check home, news detail, announcement detail and
  listings at desktop and mobile widths; test menus, links, attachments,
  keyboard focus, zoom/reflow and absence of horizontal overflow.
- [ ] Ask reviewer for an independent diff review and fix concrete regressions
  with regression tests first. Do not weaken existing assertions or suppress errors.
- [ ] Update `DESIGN.md` and `docs/ARCHITECTURE.md` for changed public seams.
- [ ] Review own diff and verify unrelated SQL changes are untouched.
- [ ] Remove this plan only after every applicable verification is green;
  otherwise retain it with outstanding checks stated explicitly.

## Risks and boundaries

- Shared CSS can affect unrelated public screens; avoid an unscoped global rewrite.
- Mockup is visual evidence, not a compliance certificate. IKM/IPAK documents,
  WBK/WBBM status, PT RSS sources and accessible video content still depend on
  verified institutional data. Do not manufacture backend fields to fill gaps.
- Six news slots are a display capacity, not a requirement to fabricate records.
- Preserve the complete configured content on mobile, including sidebar/footer.
- Read installed Next.js guidance before application code changes. Keep existing
  server/client boundaries and server-only secrets unchanged.
