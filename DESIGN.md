---
name: Pengadilan Negeri Tanah Grogot
description: Editorial Indonesian Court — a dignified, accessible visual system for a district court's public website
colors:
  # Primary judicial reds
  brand-deep: "#6b1111"
  brand-main: "#8d1f16"
  brand-bright: "#bf3d1f"
  display: "#5a120e"
  # Secondary golds and ambers
  brand-gold: "#d67610"
  chrome-amber: "#fca311"
  focus-ring: "#b45309"
  accent-amber: "#b97b15"
  # Tertiary greens
  accent-green: "#137a37"
  accent-green-soft: "#deefe3"
  # Neutral warm creams and browns
  bg: "#ece7e0"
  surface: "#f6f1eb"
  surface-strong: "#fffaf5"
  surface-muted: "#efe8df"
  survey-cream: "#fbf5e6"
  text: "#362722"
  muted: "#765947"
  line: "rgba(115, 74, 45, 0.12)"
  # Dark chrome (header, utility bar, footer)
  chrome-maroon: "#4a0e0e"
  chrome-header-start: "#7a1e09"
  chrome-header-end: "#aa3d0e"
  footer-maroon: "#5a0e0e"
typography:
  display:
    fontFamily: "Marcellus, Georgia, serif"
    fontWeight: 400
    usage: "Screen titles, section headers, hero display"
  reading:
    fontFamily: "Lora, Georgia, serif"
    fontSize: "clamp(1.05rem, 0.95rem + 0.3vw, 1.15rem)"
    usage: "Article body copy, long-form reading"
  body:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "calc(16px * var(--user-font-scale, 1))"
    fontWeight: 400
    usage: "Navigation, UI elements, metadata, form inputs, footer"
  label:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontWeight: 600
    fontSize: "0.75rem"
    usage: "Utility bar text, badges, small metadata labels"
rounded:
  card-xl: "30px"
  card-lg: "24px"
  card-md: "18px"
  card-sm: "14px"
  button: "12px"
  search-pill: "28px"
spacing:
  touch-target-min: "44px"
  shell-gap: "18px"
  gap-standard: "16px"
  gap-editorial: "24px"
  article-measure: "72ch"
  article-measure-wide: "100% (halaman static pages only)"
components:
  button-primary:
    backgroundColor: "{colors.brand-main}"
    textColor: "{colors.surface-strong}"
    rounded: "{rounded.button}"
    height: "44px"
    padding: "0 22px"
  button-primary-hover:
    backgroundColor: "{colors.brand-deep}"
    textColor: "{colors.surface-strong}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.brand-main}"
    rounded: "{rounded.button}"
    height: "44px"
    padding: "0 22px"
  button-ghost-hover:
    backgroundColor: "rgba(141, 31, 22, 0.08)"
    textColor: "{colors.brand-deep}"
  search-input:
    backgroundColor: "rgba(255, 255, 255, 0.85)"
    textColor: "{colors.text}"
    rounded: "{rounded.search-pill}"
    height: "56px"
    padding: "0 24px 0 50px"
  nav-link:
    textColor: "rgba(255, 255, 255, 0.82)"
    height: "78px"
    padding: "0 12px"
---

# Design System: Pengadilan Negeri Tanah Grogot

## Overview

**Creative North Star: "The Editorial Indonesian Court"**

The visual system evokes the dignity, authority, and warmth of a modern legal gazette. It borrows from the tradition of Indonesian court identity — the deep judicial maroons and gold accents regulated by Mahkamah Agung guidelines — and pairs them with the tactile warmth of paper and cream surfaces. The result reads as an official document that happens to be a website: authoritative but not cold, formal but not distant.

The system is deliberately high-contrast and generous. Body text sits at 11.6:1 against the page background, far above WCAG AA, because a government site serving a full spectrum of citizens (including low-vision and dyslexic users) cannot afford thin or fashionable low-contrast type. Interactive elements are oversized (44px minimum touch targets) and every state change is visible without relying on color alone.

The CMS admin surface (shadcn/ui at `/cms`) shares the warm hue family via OKLCH tokens but is operationally denser than the public site. It is a workspace, not a showcase — its design defers entirely to shadcn conventions with a warm-neutral tint.

**Key Characteristics:**
- Warm paper surfaces (cream, not white) with judicial maroon chrome
- Three-family typography: Marcellus for display, Lora for reading, Source Sans 3 for everything else
- Soft, warm-toned shadows (never black) on large radii
- Accessibility modes as first-class features, not overrides
- Bahasa Indonesia locale throughout

## Colors

The palette is a warm, paper-based system anchored by judicial reds with gold accents — regulated by court identity guidelines, not aesthetic preference.

### Primary
- **Courtly Deep Maroon** (#6b1111): Button hover states, deep accents, the darkest end of the judicial ramp. Use for emphasis that primary red cannot reach.
- **Primary Judicial Red** (#8d1f16): The workhorse accent — primary buttons, links, active states, chart bars. Appears on roughly 5-10% of any screen.
- **Highlight Crimson** (#bf3d1f): Brightest judicial tone; used sparingly for gradients and hover accents on dark surfaces.
- **Oxblood Display** (#5a120e): The default heading color on light surfaces. Darker and browner than Primary Judicial Red to maintain 11:1 contrast for large text.

### Secondary
- **Noble Court Gold** (#d67610): Signature accent — the reading-progress bar gradient, blockquote border rules, table header tints. Never used for body text (2.64:1 on cream — fails contrast as text; passes as decorative accent).
- **Gavel Amber** (#fca311): The chrome accent — utility-bar focus outlines, header bottom border, skip-link background, nav-link hover underlines on dark maroon. Passes 3:1 against all chrome surfaces; fails on cream (do not use on light backgrounds).
- **Verdict Amber** (#b45309): The focus-ring token for all light and dark-mode surfaces. Passes 3:1 against every surface in every contrast mode. Use for focus outlines on cream, dark mode, and yellow/black mode.
- **Caution Ochre** (#b97b15): Semantic warning accent (2.89:1 — decorative or large-text only on cream).

### Tertiary
- **Justice Green** (#137a37): Semantic success color — healthy status badges, survey widget accents, disk-usage bar fills. Passes 4.42:1 on background.
- **Soft Justice Green** (#deefe3): Success badge background tint, survey widget call-to-action hover background.

### Neutral
- **Warm Paper** (#ece7e0): Page background. The base canvas.
- **Cream Surface** (#f6f1eb): Default card and container surface.
- **Bright Cream** (#fffaf5): Elevated interactive surface — selected states, primary button text.
- **Muted Parchment** (#efe8df): Muted layout wrapper, disk-usage bar track.
- **Survey Parchment** (#fbf5e6): Warm cream tint for the survey sidebar widget.
- **Dark Walnut** (#362722): Primary body text color (11.6:1 on Warm Paper).
- **Aged Chestnut** (#765947): Secondary body text, metadata, placeholder text (5.19:1).
- **Faint Umber Line** (rgba(115, 74, 45, 0.12)): Hairline borders and separators on light surfaces.

### Chrome (dark maroon surfaces)
- **Bar Maroon** (#4a0e0e): Utility bar background (topmost strip).
- **Header Maroon Gradient** (#7a1e09 → #aa3d0e): Site header background, 100deg linear gradient. Nav text is 82% white (4.7:1 minimum on the lightest stop).
- **Footer Maroon** (#5a0e0e): Site footer background.

### Named Rules
**The One Red Rule.** Primary Judicial Red is the only accent used for interactive elements on light surfaces. Gold and amber are decorative or chrome-only. A screen with red buttons, red links, and red chart bars has used its full accent budget.

**The Chrome/Light Split Rule.** Every accent color has a defined surface territory. Gavel Amber lives on maroon chrome only; Verdict Amber lives on light and dark-mode surfaces only. Never cross them.

## Typography

**Display Font:** Marcellus (400 weight only, with Georgia serif fallback)
**Reading Font:** Lora (variable weight, with Georgia serif fallback)
**Body/UI Font:** Source Sans 3 (variable weight, with system-ui fallback)

**Character:** The Marcellus/Lora pairing evokes engraved court signage paired with a readable gazette. Marcellus has inscriptional, slightly flared letterforms suited to formal authority. Lora is a warm serif optimized for screen reading sessions. Source Sans 3 handles the operational layer — navigation, metadata, inputs, labels — with quiet neutrality.

All three fonts load via `next/font` with `latin` subset, exposed as CSS custom properties `--font-display`, `--font-reading`, `--font-body` on the `<html>` element.

### Hierarchy
- **Display** (Marcellus 400, clamp sizes per component, line-height ~1.1): Screen titles and section headers. The sr-only `<h1>` on the home screen uses this role invisibly.
- **Headline** (Marcellus 400, ~2.2rem): Card titles, widget headers, listing section titles.
- **Title** (Source Sans 3 700, ~1.1-1.25rem): Sub-section headers, card group labels, nav items.
- **Body** (Source Sans 3 400, 16px × user font scale, line-height 1.6): Navigation, UI elements, metadata, footer.
- **Reading** (Lora 400, clamp(1.05rem → 1.15rem), max-width 72ch): Article body copy on prose detail screens. Halaman (static pages) are the exception — they run the full content column via `.article-body--wide` (`--measure-wide`), because page content (tables, structured sections) suffers inside a 72ch column.
- **Label** (Source Sans 3 600-700, 0.75rem): Utility bar text, badges, small metadata.

### Named Rules
**The Three Voice Rule.** Marcellus speaks for the court (titles), Lora speaks for the content (articles), Source Sans 3 speaks for the interface (everything else). A text element that does not clearly belong to one of these three voices has been misassigned.

**The Scale Rule.** Body text respects the user's font-scale choice via `calc(16px * var(--user-font-scale))`. Never hard-code a body font size that bypasses this variable.

## Layout

The public site uses a single-shell model: a sticky maroon header (utility bar + navigation) above a content region, with a full-width maroon footer below.

- **Shell container:** `width: min(1392px, calc(100vw - 32px))`, centered, 18px gap between columns.
- **Two-column pages** (home, listing, statistics): content column `flex: 1 1 0; min-width: 0` with sidebar `flex: 0 0 30%`. Collapse to single column below 1024px.
- **Single-column pages** (articles, contact, search): full-width content within the shell.
- **Breakpoints** (mobile-first): sm 640px, md 768px, lg 1024px, xl 1280px.
- **Touch targets:** minimum 44×44px on all interactive elements at mobile breakpoints; 28px social icons scale up via media query on touch contexts.
- **Reading measure:** 72ch maximum line length for article body copy (`--measure`). Exception: halaman (static pages) run the full content column (`--measure-wide`) since they carry tables and structured content; berita/ketua prose keeps 72ch.

Spacing rhythm uses Tailwind default steps with editorial gaps at 16px (standard) and 24px (section-level).

## Elevation & Depth

The system uses soft, warm-toned shadows on generous radii — never pure black, never hard offset. Shadows carry a warm brown tint drawn from the brand ramp so they read as depth within the paper world, not as drop-shadow decoration.

### Shadow Vocabulary
- **Soft editorial** (`0 16px 34px rgba(78, 30, 16, 0.08)`): Default resting shadow for surface cards and containers.
- **Strong editorial** (`0 22px 44px rgba(37, 8, 5, 0.24)`): Elevated states — modals, the accessibility widget panel, lightbox overlays.
- **Button hover lift** (`0 6px 18px rgba(78, 30, 16, 0.18)`): The subtle lift under hovering buttons, paired with `translateY(-1px)`.
- **Primary button hover** (`0 8px 22px rgba(107, 17, 17, 0.32)`): Deeper red-tinted shadow for primary button hover states.

### Named Rules
**The Warm Shadow Rule.** Every shadow uses a brown or maroon RGB tint, never pure black. A neutral gray shadow breaks the paper illusion.

## Shapes

The form language is generous and editorial — large radii on containers, smaller radii on controls, full-round on search inputs.

- **Card radii:** 30px (XL, hero cards), 24px (LG, standard cards), 18px (MD, compact cards), 14px (SM, small tiles).
- **Button radius:** 12px — smaller than cards to signal interactivity.
- **Search pill:** 28px radius (fully round at 56px height).
- **Borders:** 1px hairlines in Faint Umber Line on light surfaces; 1.5px borders on buttons; 2px Gavel Amber border on the header bottom edge.

The signature silhouette is the cream card with warm hairline border, generous padding (18-24px), and soft editorial shadow — a document resting on a desk.

## Components

### Buttons
- **Shape:** 12px radius, min-height 44px, padding 0 22px, 1.5px border.
- **Primary:** Primary Judicial Red (#8d1f16) background, Bright Cream text. Hover: Courtly Deep Maroon (#6b1111) + deep red shadow + 1px upward translate.
- **Ghost:** Transparent background, Primary Judicial Red border and text. Hover: 8% red tint background, Courtly Deep Maroon text.
- **Focus:** 3px Verdict Amber outline (#b45309), 2px offset. In focus-mode: 4px outline + 7px dark halo.
- **Transition:** 160ms ease on transform, shadow, background, color, border-color. Disabled: 55% opacity, no transform.

### Cards / Containers
- **Corner:** 24-30px radius.
- **Background:** Cream Surface (#f6f1eb) default; Bright Cream (#fffaf5) for selected/interactive states.
- **Shadow:** Soft editorial at rest, strong editorial on hover/elevation.
- **Border:** 1px Faint Umber Line hairline.
- **Padding:** 18-24px standard, clamp for hero cards.

### Inputs / Fields
- **Search hero:** 56px height, 28px radius (pill), 85% white background, 1px warm border, brand-red border + soft red glow on focus.
- **Form inputs:** Source Sans 3, Dark Walnut text, Aged Chestnut placeholder, brand-red border on focus.

### Navigation
- **Utility bar:** Bar Maroon (#4a0e0e), 12px Source Sans 3 labels, 80% white text, 28px social icons (44px on touch), Gavel Amber focus outlines.
- **Site header:** Header Maroon Gradient (100deg), sticky, 2px Gavel Amber bottom border. Nav links 78px min-height, 82% white text, Gavel Amber hover underline. Dropdowns: solid #7a1e09, 10px radius, Gavel Amber border tint.
- **Mobile:** Hamburger (40px, 8px radius, 20% white bg) opens a solid #7a1e09 drawer with Gavel Amber focus states.

### Ketua Greeting Card
The signature editorial component. Large drop-cap first letter, two-column grid (photo + text), cursive signature block, Courtly Deep Maroon left-rule accent on the person block. Uses Lora for the greeting body.

### Reading Progress Bar
A fixed 3px progress indicator at the top of article detail screens. Noble Court Gold to Courtly Deep Maroon gradient (left to right). Width transitions at 50ms linear, rAF-throttled.

### Accessibility Widget
The system's most distinctive component. A floating trigger opens a 320px cream panel offering: contrast modes (default, high, yellow/black, dark), dyslexia font, user font-scale slider, focus mode, reading guide, skip-link toggle. 3px Verdict Amber focus outlines, 20px radius, strong editorial shadow. Panel background is 98% Bright Cream.

## SK-127 Public Template Overlay

The public shell (`(public)` route group, `.public-shell` scope only — the CMS admin at `/cms` is untouched) follows the approved `docs/design/mockup-sk-127.html` direction (Lampiran II):

- **Outer template background** is exactly `#9a2109`; reading surfaces stay light — `main` renders as a centered paper sheet (`min(1500px, 100%)`, `var(--bg)`), so the judicial red shows as the frame stage around it on wide viewports. Contrast modes re-token `--bg`, so the sheet follows high-contrast/dark/yellow-black automatically.
- **Header** follows approved option A (2026-10-25): solid institutional red `#9a2109`, with emblem, full two-line institution identity, navigation and actions aligned in one row. The slim contact/social strip remains separate. Below 1400px, navigation uses the existing disclosure drawer; below 769px, search and contact actions move into that drawer. WBK and WBBM are independent optional images beside social links, sourced from public settings `wbk_logo` and `wbbm_logo`. Empty, unsafe and failed sources render no logo or placeholder. No certification assets are supplied by default.
- **Restrained tokens** (mockup restraint overrides the legacy 24–30px radii within `.public-shell` only): surface radius 10px (compact 8px), tile radius 6px, one warm shadow (`0 10px 24px rgba(78,30,16,.08)`); banner keeps a deeper stage shadow.
- **Component vocabulary:** `PublicBanner` (shared hero banner) + `ServiceGrid` (all configured quick links visible at once — never a single-item rotation; internal links via `next/link`, external via `target="_blank" rel="noopener noreferrer"`, explicit empty state) render on the home screen **and** on berita/pengumuman detail screens (frame continuity via local `DetailPublicFrame` props built from the already-fetched homepage payload — no wire-contract changes).
- **Homepage information slider:** optional homepage-only `HomepageSlider` sits between the unchanged banner and services. The first eligible item renders statically in Packet 1E. Desktop uses a solid judicial-red panel over the image; below 760px the panel stacks beneath it. A shared grid cell keeps the desktop overlay in normal flow so long content can grow. Images load lazily; the CTA stays in the same tab. A light focus outline maintains contrast against the red panel. The yellow-black mode retains its existing yellow-on-black link styling. No controls or timers ship until their later packets.
- **Home order (Lampiran II):** banner → optional homepage slider → services → paired maklumat/greeting → berita grid (display capacity 6, 3×2 desktop) → dated announcements (date block parsed from mapper meta; unparseable dates are shown as plain meta, never invented) → grouped RSS (grouped by real configured source; explicit empty state) → jadwal sidang → gallery/video → contact (only configured phone/email/address; honest "belum tersedia" otherwise). Remaining topics (kegiatan, relaas) stay reachable through the tabbed panel.
- **Sidebar reflow:** below 1024px the `.sidebar-column` stacks under the content on all public two-column pages — supporting information is reflowed, never hidden.
- **Sidebar parity (SK-127):** the home sidebar and the berita/pengumuman detail sidebar share one supporting widget set (`components/public/supporting.tsx`): search (GET `/pencarian?q=…`), translation control, service hours (one extracted widget, identical fallbacks), configured official links (`sidebar_links`) and social links (`social_links` — safe schemes only, no invented sources), and visitor statistics from the existing `visitor_stats` payload (real zeros render as `0`, missing metrics as `–`, absent payloads render an honest empty note — never defaults). Extras are omitted on `/preview/*` routes; the hours card keeps its always-on behavior.
- Data honesty rules apply: no prototype placeholders, synthetic seals, fabricated awards/statistics/dates, or invented RSS sources in production surfaces.

## Do's and Don'ts

### Do:
- **Do** use Warm Paper (#ece7e0) as the page background — never pure white on public screens.
- **Do** use Verdict Amber (#b45309) for focus outlines on all light and dark-mode surfaces. It passes 3:1 everywhere.
- **Do** keep article body copy in Lora with a 72ch maximum measure (halaman static pages excepted — full column via `.article-body--wide`).
- **Do** tint all shadows warm brown or maroon, never pure black.
- **Do** respect `prefers-reduced-motion` — transitions must resolve instantly (0.01ms) without losing their end state.
- **Do** maintain 44px minimum touch targets on all interactive elements at mobile breakpoints.
- **Do** use Bahasa Indonesia for all public-facing text, dates, and labels.

### Don't:
- **Don't** use Noble Court Gold (#d67610) or Gavel Amber (#fca311) for body text on cream surfaces — both fail WCAG contrast as text.
- **Don't** use Gavel Amber (#fca311) for focus outlines on light surfaces — it fails 3:1. It is chrome-only.
- **Don't** animate layout properties (width, height, top, left) casually. Use transform and opacity.
- **Don't** introduce cool-toned grays (Tailwind `gray-*`) on public surfaces. Use the warm neutral tokens (`site-text`, `site-muted`, `site-surface`).
- **Don't** use `border-l-4` side-tab accents on cards. Status is conveyed by badge or tint, not by a colored edge stripe.
- **Don't** use pure black (#000) for text on cream — use Dark Walnut (#362722) which carries the warm undertone.
- **Don't** stack a 1px hairline border under a wide soft shadow on cards without checking the ghost-card effect. Prefer one elevation declaration per surface.
