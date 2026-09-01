# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

- **Backend:** PHP 8.3+, Laravel 12+, Filament v4 ops console, Sanctum v4 auth, SQLite/MySQL 8
- **Frontend:** Next.js 16, React 19, TypeScript 5, Tailwind v4, shadcn/ui 4, TipTap 3
- **Auth:** Sanctum cookie sessions (admin) + HMAC-signed (server-to-server public reads)
- **Deploy:** cPanel shared hosting via in-repo Updater subsystem (signed release artifacts)
- **Infrastructure:** Apache, single-server VPS

## Users

Two audiences, equal weight in product decisions:

**Internal CMS Operators:** Admin IT (full system access, destructive ops, user management, menu builder, theme config) and Staff Humas (content CRUD for berita, pengumuman, halaman, prestasi, lelang, relaas, maklumat, statistik, survei). Both log in daily via the CMS SPA at `/cms`. The CMS must be fast, safe, and simple enough for non-technical staff to publish public-facing content.

**Public Visitors (Masyarakat):** Citizens of Kabupaten Paser, journalists, legal professionals, and other parties seeking court information — jadwal sidang, perkara status, berita, pengumuman, prestasi, the court's location, contact, and hours. They enter via the public site. A subset are users with disabilities (low vision, motion sensitivity, dyslexia) who rely on the accessibility widget. Public visitors never authenticate.

## Product Purpose

A modern, purpose-built headless CMS that replaces PN Tanah Grogot's legacy WordPress site. It serves the court's legal obligation to publish transparent, accessible information to the public while giving internal staff an efficient content management tool. Success means: (a) the public finds court information quickly and understandably, (b) internal staff can publish and update content without frustration or training overhead, (c) the system is secure, reliable, and maintainable on shared hosting by a single IT admin.

## Positioning

A headless CMS purpose-built for an Indonesian district court. Unlike generic CMS platforms or off-the-shelf WordPress replacements, this system is tailored to PN Tanah Grogot's specific workflows: SIPP jadwal sidang integration, RSS feeds from Mahkamah Agung and Badilum, Maklumat Pelayanan as verified-image documents, a navigable archive of court prestasi and inovasi, and the accessibility and contrast modes a public-facing government site must provide. Its unique mechanism is the tight coupling between court operations (DIY admin IT, no full-time developer) and public transparency obligations, enabled by a self-hosted pipeline that the court itself controls end-to-end.

## Operating Context

- The site is the court's official public face — downtime, data loss, or defacement is a legal and reputational incident.
- Admin IT is a single person with modest development skills; the system must be operable and recoverable by one person.
- Staff Humas may have minimal technical skill; the CMS editor must be WYSIWYG with guardrails.
- The Updater subsystem handles self-deployment from signed GitHub releases — no CI/CD infrastructure beyond what ships in the repo.
- The WordPress import is a one-time migration (fossilized). The importer is gated behind `WORDPRESS_IMPORT_ENABLED`.
- SIPP jadwal sidang is scraped from an external subdomain; RSS feeds are pulled from MA and Badilum.
- Statistik pengunjung is tracked per-visitor; statistik perkara and survei data is entered manually by staff.
- The court's brand and identity are regulated by MA guidelines — the judicial maroon, gold, and PN Tanah Grogot logo are not negotiable.

## Capabilities and Constraints

**Confirmed features:**
- Public site: dynamic navigation, jadwal sidang, berita/pengumuman/relaas tabs, aplikasi slider, YouTube gallery, RSS sidebar, statistik perkara chart, survei widget, inovasi banner slider, maklumat image lightbox, prestasi gallery, floating WA button, accessibility widget, visitor stats, Google Maps embed footer.
- CMS: full CRUD for posts/pages/media (multiple images, video embed), WYSIWYG editor (TipTap) with live preview, gallery sync, menu builder (drag-drop hierarchy), user management (NIP + password), theme color customization, footer settings, jam-kerja sidebar config, maklumat image upload, statistik perkara input, survei data input, audit log.
- Ops: Updater (signed release cutover), Filament dashboard (site settings, health widgets), backup/restore runbooks.

**Constraints:**
- Two secret types: `BACKEND_API_SHARED_SECRET` (runtime) and `BACKEND_API_BUILD_SHARED_SECRET` (release builds, exactly 64 hex chars). Wrong combo = signed-read failures.
- Allow-listed build origin via `BACKEND_API_ALLOWED_ORIGIN` — reject unauthorized frontend builds.
- cPanel shared hosting: resources capped, no SSH (shell access via cPanel terminal), no Docker, no long-running processes. Queue worker must be a cron-triggered runner.
- No external monitoring service; health check at `/status`.
- The Updater cannot be tested in CI/CD — deploy-pipeline testing is manual.
- The frontend cannot reach the backend at build time without the correct origin token.
- WordPress importer routes 404 and commands abort unless `WORDPRESS_IMPORT_ENABLED=true`.
- Admin roles restricted: `admin_it` for destructive ops, `admin_staff` for content; routes enforce per-route.
- Session encryption is ON (`SESSION_ENCRYPT=true`).

**Undecided:**
- Whether the WordPress importer will be removed after migration settles. Currently fossilized and gated.
- Whether the Updater will eventually be replaced by a simpler deploy mechanism (under evaluation per ADR-001).

## Brand Commitments

- **Name:** Pengadilan Negeri Tanah Grogot (PN Tanah Grogot)
- **Logo:** `/assets/pn-tanah-grogot-logo.png` (court emblem, used on CMS login and public header/footer)
- **Theme direction (committed via DESIGN.md):** "Editorial Indonesian Court" — judicial maroon (deep `#6b1111`, main `#8d1f16`, bright `#bf3d1f`), gold `#d67610`, warm paper cream palette (`#ece7e0` bg, `#f6f1eb` surface). The DESIGN.md records the visual contract and is version-controlled.
- **Typographic voice committed:** Three-family stack — Marcellus (display serif headers), Lora (reading serif for article body), Source Sans 3 (meta/UI sans). Fonts loaded via `next/font` in the public layout.
- **Accessibility modes are part of the brand identity:** high-contrast, yellow/black, dyslexia font, user font-scale slider, focus mode, reading guide — these are shipped features, not afterthoughts.
- All text on the public site is Bahasa Indonesia.

## Evidence on Hand

- **prd.md** at repo root — comprehensive project requirements document (the full PRD).
- **DESIGN.md** at repo root — committed visual system contract (palette, typography, spacing, elevation, accessibility).
- **AGENTS.md** at repo root — concise workspace instructions with stack, commands, gotchas, and architecture non-obvious parts.
- `ops/` directory — deployment, environment, backup, update, and migration runbooks.
- **Previous audits:** `docs/audit-YYYY-MM-DD/` — dated security and architecture reviews.
- **ADR documents:** ADR-001 (Updater scope), ADR-002 (wire contract types, no codegen), ADR-003 (CSP unsafe-inline).
- **Memory bank:** `.zcode/cli/memories/projects/web-cms-*/` — accumulated project context across sessions.
- **Evidence that does not yet exist:** No user research interviews, no usability test results, no public survey feedback beyond the survei widget scope. No competitor analysis.

## Product Principles

1. **Court operations first.** Every design and engineering decision must serve the court's statutory transparency obligations and the staff who fulfill them daily. What helps the public find information faster or the staff publish more reliably wins over what is technically elegant.
2. **One-person IT admin is the floor.** The system must be operable, recoverable, and understandable by a single non-specialist IT officer. Complexity deferred to the operator is bad; complexity absorbed into the code is acceptable if the operator doesn't need to know about it.
3. **Public trust is non-negotiable.** The site is an official government publication. Data accuracy, uptime, and security are not features — they are baseline requirements. Accessibility is a legal obligation, not a nicety.
4. **The Updater is a sealed liability.** The deployment subsystem is necessary but inherently risky. It must remain bounded, tested conservatively, and never expanded without dedicated deploy-pipeline validation.
5. **Ship boring, maintainable code.** The product will outlive any single developer. Prefer standard Laravel and Next.js patterns, few dependencies, and code that reads like the framework intended it. Custom abstractions must justify themselves by saved complexity, not aspirational generality.

## Accessibility & Inclusion

- WCAG AA is the baseline (confirmed by DESIGN.md and implementation: contrast passes, focus rings, skip link, landmarks, keyboard nav).
- The product ships three built-in contrast modes: default (warm cream), high-contrast (white/black), and yellow/black (simulated vision disability).
- Dyslexia-friendly font mode toggles Arial/Verdana with increased letter/word spacing.
- User font-scale slider via CSS custom property `--user-font-scale`.
- Opt-in enhanced focus mode: 4px outline + dark halo for users who need high-visibility focus.
- Reading guide bar for line-tracking support.
- Touch targets ≥ 44px enforced at mobile breakpoints.
- `prefers-reduced-motion` respected with instant 0.01ms kill switch (transitions resolve in one frame).
- Screen reader: skip link (togglable), `aria-expanded` on hamburger, aria-hidden on decorative progress bar, descriptive alt text on all public images.
- Bahasa Indonesia locale throughout; dates formatted for Indonesian locale.