# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Add a `Lihat semua <kategori>` link to the homepage topic cards (Berita
  Terkini, Pengumuman, and the Kegiatan dan Relaas tabs) that opens the
  category's full, paginated listing. The tab link follows the active tab, and
  every link stays visible when the category has no posts yet.
- Support nested bullet and numbered lists in the Page and Post editors:
  Tab/Shift-Tab (or the new **Indent/Outdent** buttons) nest an item under its
  previous sibling, and a **Mulai nomor dari** control sets the first number of
  the ordered list at the caret. `start`, nesting, and the pasted marker `type`
  now survive the frontend sanitizer and the backend purifier, and the published
  article shows the same nested markers.
- Add a **Hapus Selamanya** button to every trash card so `admin_it` can
  purge a single file or gallery item without ticking its checkbox first.
  It opens the same confirmation and reuses the bulk force-delete endpoints;
  cards that are still referenced keep the protected-item warning, and
  `staff_humas` does not see the button.
- Offer Heading 2 through Heading 6 in the Page and Post editor block-type
  dropdown, and add H5/H6 to the sidebar heading-level select. H4 blocks now
  report their own level instead of falling back to "Paragraph", and the
  published article styles H5/H6 with the same display font and colour as
  H2–H4.

### Changed

- Serve the public API from the Cloudflare edge even when the origin fails:
  successful public reads now send the edge policy in
  `Cloudflare-CDN-Cache-Control` (`max-age=300`, `stale-while-revalidate=300`,
  `stale-if-error=86400`), while browsers keep `Cache-Control: public,
  max-age=60`. The old `s-maxage=300` disabled both stale directives at
  Cloudflare, so an expired copy blocked on the origin and a backend stall
  could still turn a cold page render into a `500`.
- Publish is now visible on the next request instead of the next revalidate
  window: after the edge purge the backend calls `POST /api/revalidate`, which
  clears the Next data-cache tag and the ISR route cache. The endpoint answers
  only to a request carrying the shared secret and fails closed when unset.
- Purge the Cloudflare edge copy of the public API after every content write,
  so a publish is visible immediately instead of waiting out the origin's five
  minute edge TTL. The purge runs after the transaction commits, collapses
  bursts into one call per 15 seconds, and never fails a save.
- Cache public CMS reads in the Next data cache for 30 seconds, with React's
  request-scoped cache in front so a cold render shares one signed fetch
  between `generateMetadata` and the page body. Preview reads stay uncached.
- Raise the per-attempt wall-clock timeout for signed CMS reads from 5 to 8
  seconds, inside the unchanged 12 second logical request budget. A backend
  that is slow but still answering no longer times out every read and turns
  each dynamic listing page into an error page.
- Stop the trash purge, file rename, metadata save, RSS source save, and PDF
  preview from starting twice. Each now runs its write through the shared
  action machine, so two clicks in the same frame send one request.
- Type the integration and import run statuses. `integration_runs.status` and
  `import_runs.status` are backed enums cast on the models, so a typo can no
  longer invent a state; the columns and the JSON responses are unchanged.
- Stop the attachment-insert dialog and the gallery batch editor from starting
  a second upload while one is in flight. Both run their submit through the
  shared action machine, so two clicks in the same frame send one request and
  the busy state cannot get stuck.
- Let the editor's primary action follow the record's own status. A draft still
  publishes, but a record set to Scheduled keeps that status instead of being
  forced to Published by every save, and the button reads Publish / Jadwalkan /
  Update accordingly.
- Retire the second submit guard. `use-resource-form` now runs its save through
  the same `idle | pending | succeeded | failed` machine as the settings hook,
  so `submittingRef` is gone; a double click still sends one request, a failed
  load still does not block saving, and create mode still submits immediately.
- Run Playwright E2E tests against the locally installed Helium browser
  instead of a cloud Chromium session. `E2E_BROWSER_EXECUTABLE` overrides the
  executable, and hosts without Helium fall back to Playwright's bundled
  Chromium. The Browserbase integration is removed.
- Remove the introductory description from the relaas listing header.
- Remove the outer service-hours heading while retaining the court and PTSP schedules.
  Keep the court and PTSP group headings at level two for accessible navigation.
- Add month and year selectors to homepage case statistics, using stored
  period data from the current year through five years earlier. Missing
  periods show an explicit unavailable state rather than zero figures.
- Default homepage case statistics to the current month in Asia/Makassar,
  independently of `active_case_period`; preserve manual historical selections.
  Successful SIPP statistics pushes advance an older active period in the same
  transaction as the snapshot import, without moving it backward on backfills.
- Frame homepage personnel portraits and adapt the Role Model and Agen
  Perubahan widget to single-column mobile and paired tablet layouts.
- Office-LAN SIPP push tokens no longer expire: `sipp:push-token` and the
  dashboard button issue them with a dedicated `sipp:push:long-lived` ability
  that `AppServiceProvider` exempts from `SANCTUM_EXPIRATION`, so the runner
  stops dying on the 14-day cycle. The exemption is scoped to an active
  `admin_it` account with an unexpired explicit `expires_at`; every other
  token still expires on schedule.
- Redesign the contact page and show a Google Maps search for the office address when no supported map embed is configured.
- Remove the RSS suffix from the Kabar Peradilan heading.
- Rename the homepage topic section to Kegiatan dan Relaas.
- Add a raised hover and keyboard-focus effect to service application cards, respecting reduced motion.
- Place homepage slider arrows at the image edges and center slide indicators along the bottom; animate slide changes with reduced-motion support.
- Redesign the homepage slide create and edit form with clearer content, image preview, and display settings sections.
- Allow direct image uploads for hero, greeting, and maklumat settings alongside media-library selection.
- Render the sidebar Jam Layanan card through one shared template so the court
  and PTSP groups cannot drift: both now use the same row markup, one icon set,
  and a single between-row divider, giving each group one separator and equal
  spacing.
- The CMS login page now names an expired or invalid security (CSRF) token
  instead of failing generically, and offers a reload button so a stale form
  can recover in one click.
- Visitor statistics refresh within a minute instead of five (snapshot cache
  60 s), and the CMS dashboard reads a fresh snapshot so a visit the operator
  just made appears immediately instead of behind the cache.
- Deploys get a token-gated restart lever (`ops/scripts/restart-app.php` plus
  `ops/scripts/restart-app.sh`) that recycles the account's Node workers after
  a frontend extract, since the account cannot restart LiteSpeed itself.

### Security

- Upgrade symfony/mime to 7.4.22 to resolve CVE-2026-45070 (email header
  injection through non-token MIME parameter names).
- Gallery updates now only change a media reference; detaching or replacing that reference no longer destroys the shared media record or its bytes. Permanent media removal stays on the media endpoints, which enforce the delete/update policy first.
- Upgrade Next.js and its ESLint configuration to 16.3.8 to resolve the
  production dependency audit failure.
- Upgrade league/commonmark to 2.10.3 to resolve the raw HTML filtering and
  Markdown table denial-of-service advisories.

### Fixed

- Media, video and maklumat dialogs now show the item as it currently is
  instead of the copy they were opened with, and close themselves when that
  item leaves the page.
- The homepage slider keeps its position on the slide the reader is actually
  looking at: a slide that leaves the collection no longer becomes active again
  when it returns, and a slider that disappears under the pointer no longer
  leaves autoplay switched off.
- Gallery tabs now narrow the whole collection instead of the current page:
  `?type=photo` and `?type=video` are real links, the badges count every
  public item, paging keeps the active tab, and the empty message says what is
  actually missing.
- The status page now refreshes itself every 30 seconds while the tab is
  visible, so its "Data diperbarui setiap 30 detik" line is true; a hidden
  tab is left alone and returning to it refreshes immediately.
- End the case-statistics loading state when the request never answers. The
  fetch now has a 15 second deadline, so a stalled connection reaches the error
  state with its retry button instead of spinning forever.
- Close the mobile menu when the layout switches to desktop, and close it in the
  same render as a route change. The old close waited on a dynamic `react-dom`
  import, so it was neither synchronous nor cancellable, and a drawer left open
  across the 1280px breakpoint covered the desktop navigation while the page
  stayed inert.
- Recover when the translation provider script never answers. A blocked script
  that fires neither `load` nor `error` used to leave the language control
  disabled for the life of the page; the load now has a deadline and a retry
  injects a fresh script.
- Show refreshed case statistics. The homepage statistics widget resolved its
  figures once at mount, so a revalidated payload reaching the same page kept
  the old numbers; it now follows the current props, keeps a fetched period
  across equal re-renders, and refetches when the clock rolls into a new month.
- Make the desktop navigation dropdown report what it shows. The panel was
  revealed by CSS `:hover` while `aria-expanded` followed React state, so it
  was visible but announced collapsed during the hover delay, and Escape left
  it on screen. State is now the only owner, and a pending hover open is
  cancelled by Escape, an outside click, or a toggle close.
- Stop the banner carousels rotating when nobody asked them to. The sidebar
  innovation banner and the application carousel now share the homepage
  slider's playback governor, so they pause while the tab is hidden, while
  hovered or focused, and under reduced motion; manual navigation stops
  autoplay until it is resumed. `useRotatingIndex` no longer accepts an
  interval, so an ungated timer cannot be reintroduced.
- Send an out-of-range public page to the last real page. A stale bookmark or a
  hand-edited `?page=` used to render an empty listing, gallery, or schedule —
  and the schedule hid its own pagination behind the empty slice, so there was
  no way back. Page numbers are now parsed defensively (`?page=abc` no longer
  reaches the API as `NaN`), clamped to the backend's last page, and the
  schedule keeps its Previous/Next controls when a page has no rows.
- Explain a failed file replacement. The dialog used to log the error and
  re-enable itself, leaving the operator unable to tell a rejected file from a
  slow one; it now shows the message and keeps the pick so a retry is one click.
- Recover from an expired CSRF token. The cached `sanctum/csrf-cookie`
  bootstrap is now dropped when the XSRF cookie disappears or a write answers
  419, so one stale token no longer makes every later save fail.
- Keep the operator on the dashboard when the session cannot be verified. A
  failed session read (backend down, network error) used to look like a logout
  and bounced to the login page even though the cookie was still valid; the
  shell now shows a "Tidak dapat memverifikasi sesi" screen with a retry, and
  only an authoritative "no session" answer clears the session.
- Reject a scheduled post or page that has no publish date. Such a row was
  accepted and then never promoted by the scheduler, so it stayed invisible
  forever. The API now answers 422 on `published_at`, and the editor disables
  the schedule action with the same reason until a date is set.
- Publish a scheduled record immediately instead of leaving it invisible. The
  public query hides future dates, so publishing a scheduled record used to
  store a status of Published with a date still in the future — live in the CMS
  and absent from the site. A publish now sets the date to the current time.
- Show list action failures instead of swallowing them. Delete, duplicate, and
  restore errors now reach the operator: the delete dialog renders the message
  inside itself because the list banner sits behind the modal, and row actions
  report through the banner when no dialog is open. Each row keeps its own busy
  state until its own request settles, so two rows can run at once and a double
  click sends a single request.
- Prevent a double click on a settings form from sending two PUTs. The shared
  settings hook now runs its write through one `idle | pending | succeeded |
  failed` machine whose `start` transition is illegal while pending, so a
  second submit in the same tick is a no-op. The slider settings page drops its
  local in-flight ref and its `message === SUCCESS_MESSAGE` check in favour of
  the hook's `status`. Visible behaviour is otherwise unchanged.
- Keep unsaved editor work protected for the whole save, not just before it.
  The Page/Post lifecycle now tracks activity, dirtiness, and outcome
  separately, so the beforeunload prompt and the dashboard navigation guard no
  longer disappear while a save is running or after it fails. Concurrent saves
  coalesce onto one request, an edit made during a save is never overwritten by
  that save's response, a slow load no longer replaces text typed meanwhile,
  a save before the record loads is refused instead of creating a duplicate,
  and a save that finishes after the editor was left no longer navigates.
  See `docs/state-machines.md` for the inventory and the remaining adoption map.
- Uploaded editor images keep their full size and the image inspector's
  width/height now take effect. A lone `figure.wp-block-image` is no longer
  auto-wrapped into a default 3-column gallery (which rendered it in one third
  of the canvas and pinned `width: 100%`), a one-image legacy gallery renders
  full width, and an authored height is stored as an inline style so neither
  Tailwind's `img { height: auto }` nor the editor clamp overrides it. The
  width/height fields also keep keyboard focus while typing.
- Keep the RSS integration fixture independent of external DNS by using
  public IP-literal URLs intercepted by the HTTP fake.
- Clear Laravel's configuration cache after CI cache validation so PHPUnit
  loads its own CMS origin and session settings. Make the password rollback
  fixture work on SQLite and MySQL, and keep heartbeat tests independent of
  external DNS and HTTP services.
  Align the updater coverage suite with the same test origins, and refresh
  the generated OpenAPI contract for version 1.22.4 and the dashboard response.
- Preserve SIPP party capacities on hearing schedules. HTML detail extraction
  now retains every published party group instead of returning only the first
  group's names, so a criminal hearing shows `Terdakwa: …` rather than a bare
  name list, and additional published roles (Penggugat, Tergugat, Turut
  Tergugat, Pemohon, Termohon, Pelawan/Terlawan) are kept when the source
  provides them. Generic or withheld source data is not assigned an inferred
  capacity: civil hearings publish one flat `Pihak` list, which stays `Pihak`.
  Re-syncing a date refreshes old summaries.
- Accept same-origin relative SIPP detail redirects, share the enrichment
  budget across the rolling window, and keep valid listing reconciliation
  available when the detail session cannot connect.
- Prevent overlapping daily visitor beacons during navigation or remount,
  and omit tab-panel semantics when statistics have only one category.
- Reject unknown restart-helper arguments and non-HTTPS hosts before sending
  a request; supply the restart token over stdin rather than curl arguments.
- Court-schedule **para pihak** is populated again. SIPP's listing table has no
  parties column and its JSON API (the only other source) does not exist on this
  install, so the sync now reads each hearing's detail page with a primed
  cookie session, a one-second delay between hearings, and a per-run cap.
  It stores published names; withheld names (empty `Pihak`) remain unavailable.
- Synced YouTube videos (homepage carousel, gallery player) now play from
  `www.youtube-nocookie.com`, matching the CMS editor's authored embeds. The
  `youtube.com` frames set a cross-site `__Secure-YEC` cookie that browsers
  reject and log; the privacy-enhanced host sets none until playback. Outbound
  "Watch on YouTube" links are unchanged.
- Switching a public page to English no longer throws `ReferenceError: __GT
  is not defined` from the GTranslate script. The provider starts loading its
  own runtime as soon as the preferred language differs from the default, and
  driving its control inside that window made it read `__GT` before the
  runtime defined it. The control is now driven only once the runtime is
  ready; if it never arrives the document is left untranslated instead.
- The `/hubungi-kami` Google Maps embed is no longer refused by the CSP on
  hosts listed in `FRONTEND_PUBLIC_HOST_ALIASES`. Those hosts are baked into
  the host-scoped headers at build time, so a release built without that
  variable served them the `default` policy, which has no
  `frame-src https://www.google.com/maps`.
- Trash cards report the real file size again: the formatter advanced its unit
  without scaling the value, so every file of 1 KB or more rendered as
  `0.0 GB`.
- Visitor tracking now records once per visitor per local (WITA) day instead
  of once per browser session, so a tab restored after midnight reports again;
  the beacon also stops flagging the day as tracked when the proxy answers
  4xx/5xx, which previously silenced every later visit in that session. Sends
  use `keepalive` so navigation cannot cancel them.
- Permanently delete selected trashed media and gallery items from the CMS
  Sampah page. The action now calls real bulk force-delete endpoints instead
  of a restore that deleted nothing, keeps files that posts, collections, or
  homepage slides still reference (reported back so the UI warns instead of
  claiming success), scopes selection per item type, and stays hidden for
  `staff_humas`. `media-files/bulk-delete` now writes the 30-day trash expiry,
  and legacy rows with a null expiry are reaped off `deleted_at`.
- Count real visitors again: the frontend proxy now forwards the browser's
  address and user agent to the visitor beacon, so distinct-visitor totals no
  longer collapse to one value per server. The all-time total is kept as a
  high-water mark, so the daily `visitors:purge` can no longer shrink it.
- Reconcile SIPP statistics by source classification ID for each validated
  period, preserving duplicate names and excluding suppressed figures. An
  approved ID manifest rejects incomplete snapshots before any period is
  replaced, and the runner verifies receiver support before pushing.
- Update the office-LAN SIPP push runner runbook: the `419 CSRF` blocker is
  resolved, and the current `401 Unauthenticated` rejection comes from the
  14-day `SANCTUM_EXPIRATION` limit on the push token.
- Exclude development Vite markers, runtime downloads, sessions, and public media from cPanel release packages.

- Place the search result count above the results instead of beside them.
- Synchronize backend and frontend OpenAPI documents with the existing PDF
  resolver, homepage activities, and `pdf_viewer_enabled` contracts; regenerate
  API types to restore the drift checks.

## [1.14.0] - 2026-09-18
### Security
- Public API responses now go through tight, positive-whitelist resources so
  internal columns can never leak to the public wire (fail-closed).
- Enforce cross-origin auth alignment (FRONTEND_URL / Sanctum stateful domains
  / session cookie); the hardcoded CORS default is removed and a misaligned
  production config now fails loudly at boot. New `php artisan auth:doctor`.
- The self-updater now authenticates the release manifest against the signed
  artifact before making any install decision, and refuses to run in a bricked
  configuration (new `php artisan updater:doctor` + boot guard).
### Changed
- The updater's legacy in-place install/rollback path is retired; the V2
  two-phase cutover is the only supported path (see ADR-005 and
  `ops/UPDATER-V2-LIFECYCLE.md`).
- Survey `(survey_type, period)` now carries a UNIQUE constraint; duplicate
  periods are rejected. Post `duplicate` runs in a transaction and `author_id`
  can no longer be transferred on update.
### Added
- Frontend wire types are generated from the backend OpenAPI spec with a CI
  drift check, so the API contract stays in lock-step.
- Editor and navigation improvements: sticky toolbars, table controls, font
  controls, collapsible multi-level submenus, and header layout fixes.
### Fixed
- Numerous CMS/editor fixes (survey education grid, homepage survey summary,
  dropdown behavior, static-page intro line).

## [1.12.0] - 2026-09-14

### Added

- **Homepage statistics filter** — perkara pidana lalu lintas (any
  classification matching "lalu lintas", e.g. "Perkara Lalu-Lintas") is
  excluded from the homepage statistics highlights, so group totals no longer
  dwarf perdata work. The full `/statistik-perkara` feed is unchanged.

### Fixed

- **Jadwal sidang past dates** — picking an explicit date now queries that
  exact day instead of intersecting with the today..+14d window, which made
  past-date filters return nothing.
- **Homepage schedule widget default** — the widget now opens on today's
  hearings using the court-local (WITA) date computed server-side; clearing
  the date browses the upcoming 14-day window.
- **Release artifacts bake a real admin API base** — the release workflow
  derives `NEXT_PUBLIC_BACKEND_API_BASE_URL` from `PRODUCTION_API_URL` and
  fails fast when the browser base is missing, loopback, or lacks the
  `/api/v1` suffix. v1.9.0–v1.11.0 release artifacts shipped the admin SPA
  pointing at the inert localhost default.

### Changed

- Frontend dev-dependency bumps (Dependabot): vitest, @vitest/mocker,
  @vitest/coverage-v8.

## [1.11.0] - 2026-09-13

### Added

- **YouTube Feed admin menu** — dedicated dashboard page for the feed URL with
  edit + "Simpan & Sinkronkan" (save persists via settings then syncs
  immediately), sync status card (last run, error message, active/total
  counts), and the synced video list. Backend mirrors the RSS admin surface:
  `/admin/youtube-feed` (index/status/sync; sync is admin_it-only).
- **Survey respondent demographics** — surveys now record total respondents,
  gender split (L/P), and an 11-category education breakdown (Tidak Sekolah
  through S3), entered in the Survei editor and displayed per survey card on
  the homepage sidebar (respondent line + per-card education grid). Entries
  without respondent data render unchanged. Validation: non-negative counts,
  L+P ≤ total, education sum ≤ total, fixed education keys.
- **Flexible survey score scale** — optional `max_score` per survey; the
  sidebar progress bar and score denominator use the survey's own scale
  (default 100) instead of a hardcoded /100.
- **Statistik perkara auto-sync** — nightly `sync:sipp-statistics --auto`
  (02:30) syncs the current month and advances the public display period
  forward-only; previously statistics only synced when an admin pushed a
  month manually, so the DB sat on the March 2026 seed data.

### Fixed

- **Jadwal Sidang Terkini empty on hearing-free days** — the homepage widget
  pinned its date filter to today (zero hearings on weekends/holidays). It
  now defaults to the backend's upcoming 14-day window; picking a date still
  filters to that exact day.
- **Homepage desync after changing the YouTube feed URL** — sync left videos
  from the previous feed active forever; sync now deactivates items the
  current feed no longer lists, so the homepage converges to the configured
  feed within the ISR window.
- Greeting card order: "Pengantar Ketua" heading now leads, with the
  court-name line beneath it as plain small-caps text (was a pill bubble
  above the heading).
- App carousel: removed the "Aplikasi Publik" eyebrow and the category badge
  (Mahkamah Agung / Pengadilan Negeri / Layanan); Maklumat widget: removed
  the duplicated "Maklumat Pelayanan" surface heading.
- Survey sidebar: removed the identical summary line repeated on every card
  (admin-editable summary field itself stays in use on /survei).

### Changed

- **Frontend package manager migrated from Bun to npm** — package-lock.json
  committed; CI, release build, git hooks, Docker dev stack, and composer
  scripts converted. Dependency versions pinned so behavior is identical
  (notable: eslint-plugin-react-hooks 7.0.1, nwsapi 2.2.23 — 2.2.27 regresses
  jsdom role-query performance).
- **Fonts self-hosted via next/font/local** — Marcellus/Lora/Source Sans 3
  latin woff2s committed; builds no longer download from Google Fonts.
- Schema snapshot + guarded delta packs for the phpMyAdmin deploy workflow
  (`ops/sql/`), including the production `audit_logs` fix.

## [1.10.0] - 2026-09-10

### Changed

- **Homepage survey widget redesigned as score cards.** Each survey (SKM / IPK / SPKP) is now
  a whole-card link to its detail page showing a tinted acronym badge, the full survey name,
  the score against a visible `/100` scale, and a rounded progress bar whose fill matches the
  badge — participation ("Isi Survei") is the widget's single filled pill button. Replaces the
  old non-clickable rows with colored edge stripes, off-palette blue/purple accents, a bare
  unscaled score, and a pure-black hover shadow — all four patterns barred by `DESIGN.md`.
  Card grammar per the Duolingo survey-card reference (getdesign.md set), tokens fully from
  the court system; no copy or API changes.

## [1.9.0] - 2026-09-10

### Added

- **Integration sync observability:** a silently-dead sync cron rendered `/jadwal-sidang`
  empty-but-healthy. `IntegrationRunCoordinator::fail()`, SIPP rolling-window terminal states,
  and `HealthCheckService` degradation paths now log with run context, and the sync commands
  ping the new optional `INTEGRATION_SYNC_HEARTBEAT_URL` (healthchecks-style: success hits the
  URL, crash or fully-failed SIPP window hits `{url}/fail`; partial windows log only; unset =
  no-op). Documented in `ops/DEPLOYMENT.md` and `.env.example`.
- **Route authorization matrix test:** every route in `routes/api.php` (124) is pinned to its
  middleware tier, plus prefix sweeps that fail if the admin group loses
  `web`/`auth:sanctum`/`admin.role`/`throttle:api` or the public group loses `api.signature`.
  A forgotten `admin.role:admin_it` tier is now unmergeable.
- ADR-004 (nonce CSP): parked with concrete re-open triggers and cost inventory — resolves the
  "pending ADR-004" reference ADR-003 has carried since 2026-09-01.
- `release.yml`: dispatch releases that override `draft=false` now require an explicit
  `allow_untagged_publish=true`, closing the path where a workflow_dispatch build (which skips
  the tag-vs-VERSION guard) publishes an untagged version.

### Fixed

- **Status and maintenance pages classify failures:** the status page previously rendered
  identical copy whether the backend host was down or answering with an error; the maintenance
  retry button gave no feedback. Both now distinguish unreachable / HTTP error / still-in-
  maintenance (new tested `lib/status-fetch.ts` classifier; aria-live hint on retry).
- **Post wire-type mirrors reconciled with the backend contract:** `author_id` is nullable
  (`number | null`) in both mirrors, `created_at`/`updated_at` are required, and `ApiAuthor`
  now reflects the full public author embed instead of `{ name }`. Fixture literals updated;
  the API did not change. Post-media mirrors remain documented key-subsets.
- One spelling for the admin_it role check (`UserController` now uses `User::isAdminIt()`);
  the AUD-26 last-active-admin_it guard is tested for the first time.

### Tests

- Backend suite at 1008 passed; frontend at 413. Local phpstan clean against the 349-error
  baseline (run with `--memory-limit=1G`).

## [1.8.1] - 2026-09-05

### Fixed

- **Vimeo embeds render again:** the embed host allowlist existed three times by hand (CMS
  mappers, sanitizer iframe check, CSP `frame-src`) and had drifted — `player.vimeo.com` passed
  validation but was silently frame-blocked. All three now generate from one shared list
  (`frontend/src/lib/embed-hosts.ts`); the https-only iframe scheme policy stays local to the
  sanitizer; a drift tripwire test fails on forward, reverse, or sanitizer-list divergence.
  CSP builder extracted to `src/lib/csp-headers.ts` as a pure function (build output unchanged
  except the vimeo addition).
- `docs/api.md` refreshed to the current wire: `public-read` limiter (300 req/min prod), new
  `GET /chrome` aggregate endpoint, ledger-shaped case statistics, `LIKE` search semantics,
  SIPP `per_page`.

### Security

- Frontend dependencies bumped past published advisories: `sanitize-html` 2.17.7 (SMIL URI-list
  XSS bypass — **not exploitable at our config**, which permits no SMIL animation tags) and the
  `@tiptap/*` set to 3.31.3 (mergeAttributes prototype pollution, fixed 3.30.4); dev-chain
  resolutions refreshed via `bun audit fix` (48 → 1 remaining: esbuild low, Windows
  dev-server-only, transitively pinned by vite).
- Backend authz pins added: unsigned `POST /api/v1/public/visitors` → 401 (fail-closed path
  previously unexercised by tests) and staff_humas can view admin visitor endpoints.

### CI

- Release frontend build retries up to 3× on prod-prerender flakes (per-attempt `.next`/ledger
  reset, fails closed after the final attempt). `composer audit` stays release-blocking; on
  pull_request events it is advisory so multi-package dependabot windows don't strand partial
  fix PRs.

## [1.8.0] - 2026-09-03

### Added

- Docker dev stack (MySQL 8) with seed-gate on fresh databases, literal `.env` generation,
  loopback-only published ports, and `chmod 600` generated env.
- Off-site backup push: optional encrypted HTTPS upload for `database:backup` with
  `remote_status` markers, plus `Heartbeat` success/fail pings and a queue-failure heartbeat
  (`QUEUE_FAIL_HEARTBEAT_URL`); ops runbooks document the cron lines and monthly restore drill.
- `GET /api/v1/public/chrome` — site settings + navigation + visitor stats in one cached request.
- `IntegrationRunCoordinator` — RSS, YouTube, and SIPP syncs now run through one
  start/succeed/partial/fail coordinator with run tracking.
- Gitleaks secret scan in CI (runs inside `backend.yml`).

### Changed

- Filament panel declared **ops-console-only** (`/admin`: settings, cutover, health); all content
  CRUD lives in the Next.js admin SPA at `/cms`.
- Public case statistics are ledger-shaped: one row per period + case type + classification
  (`sisa_bulan_lalu`, `perkara_masuk`, `putus`, `minutasi`, `belum_minutasi`, `sisa`).
- Homepage rework: hero panel removed, sidebar widgets separated into own cards, "Sisa Bulan
  Lalu" surfaced first, "Belum Diminutasi" always visible, chart moved to the six case-stage
  metrics; contact page social pills became brand-icon buttons, APH links became compact cards.
- Screen-by-screen copy trims on jadwal-sidang, pengantar-ketua, profil-layanan, and hubungi-kami
  (intro/summary boilerplate removed via mappers, pinned by mapper tests).
- Design-audit remediation (8 critique runs): nav dropdown hugs content, single Beranda crumb on
  listings, paginated canonical URLs via `metadataBase`, non-PDF attachments excluded, shared
  pagination control.
- Architecture rounds 10–11: dead API-codegen layer removed (~6.5k LOC), `PageController` merged
  into `PostController` behind route-group `postType`, media controllers call upload/replace/
  trash actions directly, wire-contract type strategy pinned (ADR-002, codegen rejected),
  updater re-evaluation triggers pinned (ADR-001) with a LOC ratchet test, CSP unsafe-inline
  re-accepted with re-open trigger (ADR-003).

### Fixed

- Security fix queue (see Security below) executed same-day after the 2026-09-01 audit — no P1s.
- Docker entrypoint: seed only fresh databases, literal printf `.env` (password-safe `$`
  escaping), composer pass-through, fail loudly on seed-gate probe errors.
- YouTube badge contrast (`.video-carousel__meta` scoping), duplicate "Inovasi Sidebar" heading
  removed, nav dropdown width.

### Security

- External and staff-authored URLs are validated before render (`safeRemoteUrl` in the mappers,
  `App\Support\ExternalLink` at RSS ingest) — blocks `javascript:`-scheme stored XSS from
  compromised feeds or staff settings.
- Post/page preview minting enforces update ownership (`PostPolicy::preview`) — signed preview
  URLs are bearer capabilities.
- Login timing equalized with a dummy hash on unknown NIPs; `App\Support\SafeFilename` sanitizes
  client filenames at upload and zip entry (path traversal).
- CSP tightened: `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`; embed URLs
  validated by exact host.
- Docker: MySQL/HTTP ports bound to 127.0.0.1, generated `.env` is 0600.
- TRUSTED_PROXIES documented (throttle buckets collapse behind proxies without it) with
  preflight checks.
- Dependencies bumped past security advisories: filament, livewire, league/commonmark.

## [1.7.0] - 2026-08-15

### Changed

- **Public search is LIKE-only on all databases:** the MySQL FULLTEXT branch is removed (it was untestable under transactional fixtures and had broken the mysql CI leg since v1.6.x). On prod MySQL, multi-word queries now match the contiguous phrase instead of any word, and 1–2 character terms now return hits; unused FULLTEXT indexes are dropped by migration `2026_08_15_000002`.
- **Updater extracted to a Composer path package** (`packages/updater`, `web-cms/updater`): deploy cutover code is versioned independently of `backend/app`; deploy behavior and `UPDATER_ENABLED` gating unchanged.
- **WordPress importer gated at both ends (fossilized migration tool):** backend routes 404 and `wordpress:*` commands abort unless `WORDPRESS_IMPORT_ENABLED=true`; the admin SPA hides the importer nav entry and page unless `NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED=true`. Both default off.
- **Backend dev toolchain refreshed, 0 advisories:** axios 1.19, vite 7.3.6, concurrently 9.2.4, tailwindcss 4.3.3; overrides force patched transitives (postcss 8.5.23, esbuild 0.28.1, nanoid 3.3.18). Stale `backend/package-lock.json` (a dead second lockfile) deleted.
- **`composer test` wrapper fixed** (`../ops/scripts/preflight.sh` — had pointed at a nonexistent path); new `composer analyse` script (1G memory).

### Fixed

- **CI mysql matrix leg green again** (broken since v1.6.x by the FULLTEXT search path, which InnoDB FTS made invisible inside transactional fixtures).
- **CI config-cache vs phpunit env interplay:** test-required flags now live in the workflow env so cached config can't shadow phpunit.xml.

### Removed

- Stray `node_modules/.vite` vitest artifact untracked; vestigial `testsprite_tests/` dirs and their packaging/ignore rules removed; release dumps and archives consolidated under `/dist`; empty `nimbalyst-local/` deleted.

## [1.6.0] - 2026-08-10

### Security

- **Seeder credentials are now environment-driven (AUD-14):** `DatabaseSeeder` requires `ADMIN_INITIAL_PASSWORD` / `STAFF_INITIAL_PASSWORD` and aborts without them; the hardcoded default admin/staff passwords are gone; accounts are created only when absent.
- **`role` is assignable again (AUD-25):** added to `User::$fillable` so `admin_it` accounts can actually be created; role round-trip covered by regression tests.
- **Self- and last-admin protection (AUD-26):** an admin can no longer delete or deactivate their own account, change their own role, or remove the last active `admin_it` (hard-delete lockout).
- **Audit trail no longer stores credential material (AUD-18):** `AuditLogger` redacts password/secret values; audit-log API and Filament view restricted to `admin_it`.
- **Login hardening (AUD-38):** NIP format validated (`digits_between:8,20`) on login and user CRUD; strict IP-only login rate limit (10/min) added against NIP-rotation stuffing.
- **Audit events for logout and failed logins (AUD-39).**
- **Status token is header-only (AUD-40):** `X-Status-Token`; the query-string token is rejected.
- **Gallery uploads are MIME-validated (AUD-15):** extension + magic-byte allowlist (images/video only; SVG/PHP/HTML excluded) — previously any file content could land on the web-served public disk.
- **Media rename/replace enforce the owner-or-admin_it policy (AUD-19).**
- **WordPress importer stores only verified images (AUD-17):** magic-byte sniffing (`finfo`) plus an executable-extension blocklist at storage; spoofed `Content-Type` headers are ignored.
- **YouTube sync is SSRF-guarded (AUD-16):** host validation + redirect rejection, mirroring the RSS/SIPP guards.
- **SSRF guard is AAAA/IPv6-aware and re-validates per URL (AUD-23):** all resolved addresses (v4+v6) are checked; importer media URLs are re-validated before every fetch.
- **Scheduled-content leak closed (AUD-24):** public detail endpoints honor `published_at <= now()`.
- **Public API hardening (AUD-41/43/44):** jadwal-sidang `per_page` clamped; visitor referer query strings stripped before storage; RSS cache keys hashed; `/api/visitors` bounded + per-IP rate-limited; preview pages never leak signed URLs via `Referer`.
- **Updater archive hardening (AUD-20/21/56):** tar symlink/device members rejected before extraction; redirects re-validated against the host allowlist on every hop; asset names sanitized (no traversal); download size caps enforced.
- **Updater backup is mandatory in production (AUD-30):** install refuses to run without `UPDATER_BACKUP_COMMAND`; rollback now reverts exactly the migrations the failed release applied.
- **Bootstrap runner containment (AUD-28):** the extracted tree must live under a fixed uploads root and is re-verified against the checksum-verified ZIP before staging.
- **Deployment-token replay closed (AUD-54):** a consumed/invalidated token can never authorize again.
- **CI supply-chain hardening (AUD-31/45):** gitleaks + setup-bun pinned to full commit SHAs; `check:client-boundary` wired into CI.
- **Ops hardening (AUD-32/33/34/35/49):** `MYSQL_PWD` (no argv password), backups `chmod 0600`, `key:generate` only when `APP_KEY` is missing, bootstrap token via header (no `db:seed` in the prod path), vhost `ServerTokens Prod` / `ServerSignature Off` / `-Indexes`.
- **Frontend URL-field validation (AUD-36):** remote embed/link URLs are scheme- and host-validated (iframes restricted to YouTube/Vimeo); CMS responses are `private, no-store` (AUD-46); TipTap link protocols and iframe `src` validated (AUD-47).
- **Dependency updates (AUD-22):** sanitize-html 2.17.6, dompurify 3.4.13 (direct), isomorphic-dompurify 3.22.0, sharp 0.35.3; stale `package-lock.json` removed (AUD-58).

### Changed

- **Updater follows allowlisted GitHub redirects (AUD-21):** release assets are fetched via manual per-hop host re-validation — self-update now actually succeeds in production (previously every download failed on GitHub's 302).

### Verified clean

- Backend: 820 tests, 3251 assertions (PHPUnit)
- Frontend: 25 files, 220 tests (Vitest)
- Pint PASS (456 files), `tsc --noEmit` clean


## [1.3.2] - 2026-07-14

### Fixed

+- **Bootstrap verifier crashes on every install (CI01):** `backend/bootstrap-runner/bootstrap-v1.php:222` called `hash('sha256_file', $path)` — `'sha256_file'` is not a valid PHP hash algorithm, causing ValueError on every install. Changed to `hash_file('sha256', $path)`.
+- **Bootstrap empty-checksum bypass (CI02):** `bootstrap-v1.php:225` allowed empty/absent checksums to skip verification entirely. Now rejects with `RuntimeException` before proceeding to mutation.
+- **Nonce throttle and challenge invalidation rolled back by outer DB transaction (SEC02):** `FrontendOperationService::activateWithNonce/cutoverWithNonce/rollbackWithNonce` wrapped `validateAndConsume()` in `DB::transaction()`. Rejection side-effects (`hitFailedSubmit()` counter increments, `invalidateLive()` manifest writes) on the default connection were silently undone by the outer rollback. Fixed by deferring rejection accounting to a post-rollback catch block via `ControlPlaneException::rejectionContext()` and `NonceAuthority::applyRejection()`.
+- **Test helper SignsApiRequests uses system `time()` while verifier uses `Date::now()` (SEC01):** `SignsApiRequests::signedGetJson/signedPostJson` generated timestamps with `time()`, but `ValidateApiSignature` gated timestamps with `Date::now()->getTimestamp()`. Test helpers now derive timestamps from the application clock, fixing frozen-clock tests (e.g. `IntegrationSyncTest` returning 401 instead of 200).
+- **PHPStan redundant `is_string` guards on header values (SEC03):** `ValidateApiSignature.php:101,155` had redundant `is_string()` calls after `empty()` already eliminated null at `:95`. Removed to clear `alreadyNarrowedType` errors.
+- **Bootstrap runner self-deletion suppresses failures (CI06):** `bootstrap-v1.php:321-341` used `@unlink()` and returned unconditional 200. Now checks unlink return values and returns HTTP 500 with error JSON on partial deletion failure.
+- **Release gate omits `composer audit` (CI08):** `.github/workflows/release.yml:83-95` ran Pint + PHPUnit but not `composer audit`. Added a `composer audit --no-interaction` step after PHPUnit.
+- **cPanel env template uses test subdomain for production (CI09):** `ops/cpanel.env.template` had `test.pn-tanahgrogot.go.id` in 4 locations where the production domain `pn-tanahgrogot.go.id` is documented in `ENVIRONMENT.md`.
+- **Frontend maintenance cache caches network errors as healthy (FE01):** `frontend/src/proxy.ts:85-88` cached network errors as `isMaintenance: false` for the full 30s TTL. Now returns `false` without caching, so the next request retries immediately.
+- **Frontend route handlers accept fractional page values (FE02):** `frontend/src/app/api/public/jadwal-sidang/route.ts:27,30` used `Number.isFinite()` which accepts `page=1.5`. Changed to `Number.isInteger()`. Added keyword length bound (200 chars).
+- **Frontend status page sends token in URL query param (FE03):** `frontend/src/app/(public)/status/page.tsx:64` sent `STATUS_PAGE_TOKEN` as a query parameter. Moved to `X-Status-Token` header (backend `StatusController` already accepts this header).
+- **Frontend budget observer unwired to signed transport (FE04):** `frontend/scripts/build-ledger.mjs:162` exports `createBudgetObserver()` but it was never passed to the CMS transport's `onAttempt` hook. Wired via `cms-transport.ts` `setDefaultAttemptObserver()` from `cms-client.ts` at module load when `BUILD_LEDGER_PATH` or `NEXT_PHASE=phase-production-build` is set.
+- **5 FaultInjection hooks lacked test arming (UP05):** Hooks at `BootstrapService.php:305,701` and `FrontendOperationService.php:358,2476,2485` were called in production code but never armed in any test. Added test entries in `BootstrapServiceStagingTest`, `ActivationFaultMatrixTest`, and `RollbackFaultMatrixTest`.
+- **setup-bun action SHA transcription error:** `frontend.yml:60` had an incorrect SHA for `oven-sh/setup-bun@v2.0.2` (`...cb23` is a transcription error; correct SHA is `...2f2b76`), causing CI to fail with "unable to resolve action."
+- **Missing `build` script in package.json:** The `build` script was accidentally removed when `build:release` was added. Restored `"build": "next build"` alongside the existing `build:release`.
+- **Missing `/api/v1` suffix in CI build env:** `frontend.yml:96` set `NEXT_PUBLIC_BACKEND_API_BASE_URL: http://localhost:8000` without the required `/api/v1` suffix, causing `ApiConfigError` during prerender.
- **setup-bun SHA pinning incorrect (release workflow):** `release.yml:120,201` had the same erroneous SHA as `frontend.yml`. The SHA for `oven-sh/setup-bun@v2.0.2` was a tag-object SHA, not a commit SHA, unresolvable by GitHub Actions. Fixed by using the `@v2.0.2` tag reference directly.
- **Production API preflight blocks CI builds:** `release.yml:210-213` preflight script curls `PRODUCTION_API_URL/health`, which fails on the `example.com` placeholder. Added a skip guard when the URL contains `example.com`.
- **NEXT_PUBLIC_BACKEND_API_BASE_URL must end with `/api/v1` (release workflow):** `release.yml:295` set `NEXT_PUBLIC_BACKEND_API_BASE_URL` to `${{ env.PRODUCTION_API_URL }}` which ends with `/api/v1/public`. Fixed to use a dedicated variable with `/api/v1` fallback.
- **scan-secrets exits 2 with no secrets:** `frontend/scripts/scan-secrets.mjs:201-202` exited code 2 when no secrets were configured, blocking the release pipeline. Changed to warn and exit 0.
- **testsprite_tests leaks into release package:** Next.js standalone mode copies the entire project tree into `.next/standalone`, leaking `testsprite_tests/` into the release tarball where the forbidden-file check rejects it. Added `rm -rf` cleanup after standalone copy in `ops/scripts/cpanel-package.sh`.

### Changed

+- **rsync includes `.env.example` in bootstrap staging (CI03):** `.github/workflows/build-bootstrap.yml:139-141` used invalid `rsync --exclude='!.env.example'` negation. Replaced with correct `rsync --include='.env.example'` before `--exclude='.env.*'`.
+- **build-bootstrap actions pinned to full SHAs (CI04):** `build-bootstrap.yml` used mutable `@v4`/`@v2` tags for actions/checkout, setup-php, upload-artifact. Pinned to full commit SHAs matching `release.yml`.
+- **build-bootstrap validates version provenance (CI05):** `build-bootstrap.yml:40-49` added a validation step that exits non-zero if `VERSION` doesn't match the `source_version` workflow dispatch input.
+- **`ControlPlaneException` extended with rejection context:** Added `$rateKey` and `$invalidation` parameters to the constructor and a `rejectionContext()` getter, enabling deferred rejection side-effects (SEC02 fix).
+- **`NonceAuthority` extended with `applyRejection()`:** New public method that applies `hitFailedSubmit()` and `invalidateLive()` outside any transaction boundary.
+- **Pint style fix:** `bootstrap-runner/bootstrap-v1.php` and 3 audit-fix files — style violations cleared to pass the Pint gate.

### Added

+- **SEC02 regression test:** `NonceAuthorityTest::test_session_mismatch_rejection_persists_after_transaction_rollback` proves rejection accounting survives outer transaction rollback by verifying the challenge state is persisted as `invalidated` after the rollback.
+- **FE02 input validation tests:** 3 new tests in `route.test.ts` for fractional page, fractional per_page, and keyword too long.

### Verified clean

+- ApiSignature unit suite: 7 tests, 35 assertions (PHP)
+- Frontend Vitest: 23 files, 191 tests
+- Frontend ESLint: 0 errors, 25 pre-existing warnings
+- Frontend TypeScript: `tsc --noEmit` clean
+- Frontend validation build: 61 static pages generated
+- Client-boundary guard: 88 files clean
+- Synthetic secret scan: both canaries absent from `.next` output
+- Backend CI Composer audit: PASS
+- Backend CI Pint: PASS (443 files, 0 issues)
+- Backend CI PHPUnit: PASS

## [1.3.1] - 2026-07-10

### Fixed
- **Mobile menu display (cascade conflict):** `globals.css` defined `.site-header__mobile-menu` twice. An unscoped right-side drawer (`position: fixed; right: 0; width: min(320px, 85vw); background: var(--surface)`, light cream) overrode the intended `@media (max-width: 768px)` full-width dark-red dropdown (`position: absolute; top: 100%; left/right: 0; background: #5a0e0e`) by cascade order, producing the broken narrow light drawer seen on phones. Removed the unscoped duplicate block, its `slideInRight` keyframes, and the orphan unscoped `.nav-link::after` underline it shipped with. No JSX changes.

## [1.3.0] - 2026-07-09

### Added
- **SIPP rolling-window sync (T1–T5):** typed SIPP parse result with confidence gate + date-match; rolling-window sync, aggregate IntegrationRun, lock, and public window; admin sync endpoint + IntegrationRunResource meta + TS types; dashboard sync actions with partial status. Deterministic tie-breaker for latest IntegrationRun ordering.
- **`public_html-all-in` cPanel layout (`--layout public-html`):** for cPanel hosts that force all files under `public_html/` and offer no Terminal/SSH or subdomain docroots. Ships `public-html-index.php` as the Laravel front controller, with `src/.htaccess` denying direct access. `migrate.php` auto-detects the `src/` subdirectory.
- **No-Terminal first-install path surfaced:** `CPANEL_DEPLOYMENT.md` §7 split into 7a (Terminal/SSH) and 7b (browser bootstrap via `migrate.php`); `cpanel-package.sh` upload checklist labels the public-html layout as the no-Terminal path.
- **WordPress import:** resume controls + production runbook; referenced-media deletion protection; posts-only media queue; retryable post imports; hardened media localization.
- `ops/scripts/setup-github-mcp.sh` — GitHub MCP server setup script + docs.
- Real SIPP HTML fixtures captured for the sync test suite.

### Fixed
- `sipp sync` test now freezes time to match the fixture date (was flaky).
- `runWithLock` throwable finalization + fillable audit columns (T2 amend).
- `analyze-rest` sample posts table scalarized.

## [1.2.0] - 2026-06-23

### Changed
- App timezone UTC → `Asia/Makassar` (WITA, +08:00). Scheduled publishes, backups, visitor rollups now fire at correct local time for the East Kalimantan court. (CP-B01)
- Default log channel `single`/`stack` → `daily` (14-day rotation) to prevent disk-quota exhaustion on cPanel shared hosting. (CP-B02)
- Removed `storage:link` from `ReleaseInstaller::installForCpanel` AND the sibling `ops/scripts/cpanel-deploy.sh` first-deploy script. The cPanel design uses `PUBLIC_DISK_ROOT` (a real directory); symlinks are unsupported on the target host. (CP-B03)
- Release workflow forbidden-file regex broadened: now covers all `.env*` variants (except `.env.example`, whitelisted), `.envrc`, `.git/`, `.ssh/`, `storage/app/private/`, `storage/logs/*.log`, TLS/SSH key material (`*.pem`, `*.key`, `id_rsa*`), `phpunit.xml`, dev tooling. POSIX ERE-compliant. (CP-P03)
- In-app updater: requested version is now enforced (admin clicking "install 1.5.0" actually gets 1.5.0); manifest JSON parse is strict (`JSON_THROW_ON_ERROR`); downloader rejects non-GitHub hosts and HTTP redirects (`withoutRedirecting()`, host allowlist = `github.com`, `api.github.com`, `objects.githubusercontent.com`). (CP-P04)
- cPanel release package now includes `composer.json` and `composer.lock` (was previously excluded) so on-server `composer install` is possible if `vendor/` is ever incomplete. (CP-P01)
- `cpanel-package.sh` rsync excludes strengthened: `storage/logs/`, `storage/app/public/`, `storage/app/private/` are now excluded as directories (not just contents).
- `MediaFileController::store()` falls back to `'public'` disk (not `'local'`) if `FILESYSTEM_DISK` is unset. Closes silent-404 path on cPanel.
- Frontend dead code removed: `frontend/src/lib/honcho.ts` + `honcho-dev-memory.ts` (instantiated a `@honcho-ai/sdk` client at module load, imported by nothing) and the `@honcho-ai/sdk` dependency itself. (CP-F01)

### Added
- `ops/scripts/cpanel-preflight.sh` — cPanel-specific deploy gate. Validates PUBLIC_DISK_ROOT, database drivers, APP_DEBUG/ENV/KEY, DB_CONNECTION=mysql, API_SHARED_SECRET length, SESSION_SECURE_COOKIE, UPDATER_ENABLED, LOG_CHANNEL=daily, timezone=Asia/Makassar, no storage:link. (CP-O01)
- `cpanel-preflight` documented in `DEPLOYMENT.md` as the cPanel deploy gate. Legacy VPS scripts (`config-audit.sh`, `env-validator.sh`, `mysql-health-check.sh`) explicitly documented as NOT for cPanel.
- `ops/cpanel.env.template` documents 8 previously-undocumented env() vars: `APP_VERSION`, `FRONTEND_APP_URL`, `TRUSTED_PROXIES`, `UPDATER_CHANNEL`, `UPDATER_DOWNLOAD_TIMEOUT`, `UPDATER_PROCESS_TIMEOUT`, `UPDATER_QUEUE`, `BACKUP_RETENTION_DAYS`. (CP-O02)

### Verified clean
- All 9 scheduled jobs WITA-safe (zero UTC assumptions, zero `setTimezone('UTC')`, zero `gmdate()`). Storage and comparison timezones are consistent. (CP-B04)
- Session/cache/queue tables present (sessions, cache, cache_locks, jobs, job_batches, failed_jobs). Fresh `migrate:fresh` smoke test clean. (CP-B05)
- Filament respects `PUBLIC_DISK_ROOT`. Every `FileUpload`/`ImageColumn` uses `disk('public')` explicitly. (CP-B06)
- Release workflow test gate: `package` job has `needs: [backend-test, frontend-test]`. No `continue-on-error` or skippable `if:`. Both `workflow_dispatch` and tag pushes honor the gate. (CP-P02)
- Shell injection allowlist complete. `ALLOWED_NODE_RESTART_COMMANDS` (empty) + `ALLOWED_BACKUP_COMMANDS` use `hash_equals` constant-time comparison. `Process` invoked with argv arrays (no `fromShellCommandline`). (CP-P05)
- Frontend standalone build path: `output: "standalone"` → `.next/standalone/server.js` → flattened to `frontend/server.js` in package. Docs say "Startup file: server.js". Smoke test boots, returns HTTP 200. (CP-F03)
- Frontend lockfile hygiene: `bun.lock` (current text format) ships correctly. CI uses `--frozen-lockfile` in all 3 workflows. (CP-F04)
- DEPLOYMENT.md and CPANEL_DEPLOYMENT.md consistency + cron entry documentation. (CP-O03, CP-O04)

### Known issue (deferred)
- **CP-F02-1**: `frontend/src/lib/cms-client.ts` is imported by 3 client components (`jadwal-sidang-widget.tsx`, `rss-sidebar-widget.tsx`, `rss-widget.tsx`). No active leak (the shared secret is NOT `NEXT_PUBLIC_`-prefixed so it's absent from the browser bundle), but the signing module is reachable from client code. These widgets fail at runtime in the browser today (they call `getJadwalSidang`/`getRssFeed` which require a signed request). The correct fix is to refactor the widgets to fetch via internal Next.js API routes and add `import "server-only"` to `cms-client.ts`. Deferred as a follow-up because it requires API route scaffolding beyond a deploy-readiness audit.

### Documentation
- `docs/superpowers/specs/2026-06-23-cpanel-production-readiness-audit-design.md` — design
- `docs/plans/2026-06-23-cpanel-production-readiness-audit.md` — implementation plan
- `docs/audit-2026-06-23/{backend,pipeline,frontend,ops}-summary.md` — per-area findings
- `docs/audit-2026-06-23/REPORT.md` — closeout

## [1.1.2] - 2026-06-22

### Changed
- CI: release workflow now runs backend and frontend test jobs before packaging; the package job fails if either test job fails

## [1.1.1] - 2026-06-22

### Fixed
- CI: Backend Pint check failing on `tests/Feature/Updater/PrivateRepoInstallPathTest.php` due to inline FQCNs instead of `use` imports
- CI: Drop Node.js 20 from Frontend CI matrix (deprecated on GitHub Actions runners, Next.js 16 needs 22+)
- CI: Add least-privilege `permissions` blocks to Backend and Frontend workflows
- CI: Remove dead `if command -v bun / else npm` fallback branches in Frontend CI (setup-bun always installs bun)

## [1.1.0] - 2026-06-21

### Added
- Updater: Release notes display, auto-check cron, private repo guidance
- WordPress import: preserve sticky flag in import mapping meta
- WordPress import: queued media import job with admin dispatch endpoint
- WordPress import: promote first inline image to featured when WP has no featured media
- WordPress import: import WordPress pages as post_type=page
- WordPress import: preserve multiple categories and tags per post
- Visitors: yearly stat and admin analytics with date range and chart breakdown
- cPanel release packaging: tar + zip artifacts with SHA256, manifest.json, version normalization, forbidden file scan
- Release workflow: tag and manual dispatch with draft/prerelease flags

### Fixed
- API: return 404 from MediaFileController download when file missing
- Auth: restrict menu, case statistic, and application admin routes to admin_it
- UI: stack Home sidebar on mobile and bump ghost button touch target
- Deps: bump guzzlehttp/guzzle and guzzlehttp/psr7 (CVE-2026-55766, CVE-2026-55767)
- CI: add year field to test fixtures for VisitorStats type
- CI: release workflow package verification (tar -O placement, PACKAGE var for CHECKSUM)

## [1.0.0] - 2026-03-29

### Added
- Initial release of PN Tanah Grogot Web CMS
- Laravel 12 backend with Filament admin panel
- Next.js 16 frontend with TypeScript
- Headless CMS architecture
- Public API with 14 endpoints
- Visitor tracking and statistics
- Integration with SIPP, RSS feeds, YouTube
- Case statistics visualization
- Survey results display
- Audit logging for admin actions
- WordPress migration tools

### Security
- Admin authentication via NIP + password
- Role-based access control (Admin IT, Staff Humas)
- Daily automated database backups
- Signed URLs for preview routes
- Input validation on all endpoints
