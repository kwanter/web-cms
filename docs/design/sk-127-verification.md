# SK 127 Redesign Verification Record

## Baseline

Before implementation, `npm run test` in `frontend/` passed:

- 135 test files.
- 1,348 tests.
- Vitest 5.0.0, 16.48 seconds.

The runner reported an existing Vite config-loader compatibility advisory.
No suppression was added.

## Palette checks

Ratios calculated from the approved hexadecimal colors using WCAG relative
luminance. These token checks do not replace rendered-page accessibility tests.

| Foreground | Background | Contrast |
| --- | --- | --- |
| `#362722` | `#f6f1eb` | 12.72:1 |
| `#765947` | `#f6f1eb` | 5.68:1 |
| `#fffaf5` | `#9a2109` | 7.80:1 |
| `#fffaf5` | `#8d1f16` | 8.65:1 |
| `#b45309` | `#f6f1eb` | 4.47:1 |
| `#fca311` | `#4a0e0e` | 7.63:1 |

The `#b45309` token is a focus indicator, not a normal-text color on that
surface; its ratio exceeds the 3:1 non-text indicator threshold.

## Unrelated working-tree changes

The pre-existing SQL changes are excluded from implementation and commits.
Baseline SHA-256 fingerprints:

```text
b8e764a80b85aa0bb83e1ccacbff49a22b8dc64f32bddd6675e97f7d16d29bff  ops/sql/README.md
fee96f457e10cfaaf48c81e15cd8494d1ca8a3680497dccc1995d696f8156c3b  ops/sql/schema-v1.22.3-personnel-profiles-46f5a6b1.sql
```

## Completion status

Implementation and the applicable source/build/browser gates are complete.
The final complete run passed 142 test files and 1,407 tests, followed by
type checking, linting, a validation build, client-boundary checks, ISR manifest
checks, budget status and secret scanning of static/server/standalone output.
The budget ledger had zero recorded attempts; this is not a new bundle-size
benchmark. The validation build is not a production release certification.

The completed root implementation plan was removed after verification, as required
by repository workflow. The approved scope remains in
`sk-127-implementation-contract.md`; this file retains the verification evidence.

## Runtime verification prerequisites

Initial inspection found no listeners on ports 3000 or 8000. The local SQLite
database contains published news and announcement content suitable for runtime
checks; it must not be edited to make screenshots appear more complete.

`composer dev` in `backend/` starts Laravel, its queue listener, log viewer and
the backend Vite server. It does not start the separate Next.js application:
`backend/package.json` defines `dev` as `vite`. Start Next.js separately with
`npm run dev` in `frontend/` when browser verification is ready. Do not run a
build against the same `.next` directory while that development server runs.

After a validation build, `check:isr-manifest` reads the generated route
manifests. The secret scanner additionally requires actual runtime/build secrets
in the scanner process environment; it does not load dotenv files itself.
Missing scanner configuration is not evidence of a clean artifact or a leak.

## Test-first implementation evidence

- Shared banner/service grid, separate header rows, home section order and detail
  frame tests failed before their corresponding production changes.
- Browser testing exposed a zero-width article on mobile: the detail container
  lacked `two-column-grid`. A new regression failed before adding the responsive
  class; the sidebar now stacks below the article.
- The legacy Hero mapper cap remains tested. Production home/detail mapping
  explicitly requests all configured Quick Links; additional tests cover seven
  links without changing the wire contract or weakening the legacy-cap assertion.
- Duplicate configured entries have render regressions guarding React key clashes.
- Supporting-data extraction was separated from client widgets after real Next.js
  runtime rejected a server call into a client module. Pure-helper and source
  boundary tests guard the neutral import path.
- Two accessibility tests failed before fixing public card theme backgrounds and
  icon-only header accessible names. A further touch-target test failed before
  increasing header actions from 41 to at least 44 CSS pixels wide.
- A post-loading browser check exposed the schedule empty-state action overflowing
  at 320 pixels. A regression failed before allowing that action to wrap within
  the schedule section; the final browser pass waited for schedule loading to end.

## Runtime browser evidence

Checks used the existing local published records with a disposable SQLite copy.
Only that copy received the repository's pending migrations. The original database,
backend source, `.env` files and production configuration were not migrated or
rewritten. Process-only origins and `APP_ENV=local` enabled the existing loopback
development path; signed API reads remained enabled. `BACKEND_API_KEY_ID=runtime`
was required for the existing visitor POST; the local build key correctly rejected
that write rather than weakening credential restrictions.

### Routes and reflow

Each route rendered HTTP 200 with visible content at 1440, 390 and 320 CSS pixels:

- `/`
- `/berita`
- `/pengumuman`
- `/berita/pelayanan-terpadu-pn-tanah-grogot-semakin-ringkas`
- `/pengumuman/seleksi-penyedia-jasa-tahun-anggaran-2026`

The automated pass reported zero page errors, one H1 per page, no nested navigation
landmarks and no horizontal page overflow. Home/detail supporting sidebars showed
search, service hours and real visitor statistics. At 390 pixels, the detail
article width was 370 pixels; at 320 pixels it was 300 pixels. Sidebar top positions
were below the respective content-column bottom positions on both narrow widths.
The final repeated pass waited for asynchronous schedule loading and network
settling. All 15 route/width combinations passed; header action targets measured
44 by 44 CSS pixels on both narrow widths.

A further 720-CSS-pixel reflow check passed for the detail article (equivalent
available width to a 1440-pixel desktop at 200% zoom). The built-in 135% text-size
preference also reflowed without horizontal page overflow. Native browser zoom and
assistive-technology certification were not performed.

### Interaction checks

| Control | Observed result |
| --- | --- |
| Mobile menu | Opens with `aria-expanded=true`; Escape closes it and restores focus to its trigger. |
| Sidebar search | Submitting `layanan` navigates to `/pencarian?q=layanan` and renders the search heading. |
| Accessibility panel | Keyboard focus plus Enter opens/closes the panel; the Next.js dev overlay can intercept pointer clicks on the floating trigger in dev mode. |
| Contrast selector | Normal, high, dark and yellow/black modes applied successfully; restored to normal after checks. |
| Header search and service links | Keyboard focus has a visible solid outline; icon-only header actions now have explicit names. |
| Attachment fixture | Published fixture retains PDF/video/audio links; same-origin PDF retrieval returned HTTP 200 with `application/pdf`. |

The local attachment post is an existing synthetic verification fixture, not a new
institutional news item. Its media links were not inserted by this redesign.

### Rendered contrast checks

With reduced motion enabled, the service tile, news heading, announcement title
and RSS title were hovered and evaluated in all four modes. Minimum measured
contrast among those elements:

| Mode | Minimum ratio |
| --- | --- |
| Normal | 12.24:1 |
| High | 21.00:1 |
| Dark | 15.21:1 |
| Yellow/black | 17.95:1 |

These are targeted checks, not a claim that every existing screen or all external
content has passed a full accessibility audit.

## Independent review and known limits

Independent review confirmed the neutral server/client seam, safe configured URLs,
real-zero statistics, preview isolation and the responsive detail-container fix.
Hover colors and nested navigation findings were fixed with regressions.

- Announcement date blocks parse the existing mapper's Indonesian date prefix;
  unparseable metadata stays readable rather than creating a false date.
- Missing visitor data intentionally displays an unavailable state; a real zero
  stays zero. Omission remains available to callers that do not pass statistics.
- Reflow applies to public two-column sidebars, including existing survey and
  statistics screens; this retains supporting information rather than removing it.
- The backend currently returns at most five news records per category. The UI
  supports six but does not invent a sixth record or change the backend limit.
- One pre-existing local YouTube fixture uses an invalid thumbnail ID and can
  produce an external image 404. No fake thumbnail or content claim was added.
- WBK/WBBM verification, PT RSS source configuration, signed survey documents and
  video captions/interpreter availability remain institutional content dependencies.
- No production deployment or release artifact publication was performed.

## Scoped delivery checks

| Check | Status and evidence |
| --- | --- |
| Data honesty | PASS: configured payload values only; unsafe links rejected; missing data and real zero covered by regression tests. |
| Responsive behavior | PASS: all 15 loaded route/width combinations stayed within the viewport; detail sidebar stacks after readable article content. |
| Interactive controls | PASS: menu disclosure/Escape, search submission, contrast selection, keyboard focus and attachment retrieval exercised as recorded above. |
| Visual purpose | PASS: required red template, light reading surfaces, visible service grid and separated identity/navigation follow the approved direction. |
| Themes and focus | PASS: targeted rendered contrast checks in all four modes; focus outlines present; icon-only action names and 44-pixel targets pinned by regressions. |
| Review and boundaries | PASS: independent seam review found no blocker; backend/API contracts unchanged; original SQL fingerprints retained. |

Delivery checks cover the changed presentation and recorded routes, not a legal
compliance certification or an exhaustive audit of all legacy/external content.
