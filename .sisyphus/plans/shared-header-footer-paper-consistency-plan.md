# Shared Header Footer Paper Consistency Plan

Target file: `web-cms-design`

Primary source-of-truth artboard:
- `Homepage - Public` (`DE-0`)

Propagation targets:
- `Page Template - Static` (`DF-0`)
- `Berita - Listing` (`DG-0`)
- `Berita - Detail` (`DH-0`)
- `Aplikasi - Listing` (`DI-0`)
- `Statistik Perkara` (`DJ-0`)
- `Maklumat Pelayanan` (`DK-0`)
- `Galeri - Foto Video` (`DL-0`)
- `Search - Results` (`DM-0`)
- `Jadwal Sidang - Landing` (`DN-0`)
- `Pengumuman - Listing` (`DO-0`)
- `Relaas - Listing` (`DP-0`)
- `Lelang - Listing` (`DQ-0`)
- `Prestasi - Listing` (`DR-0`)
- `Survei - Results` (`DS-0`)
- `Hubungi Kami` (`DT-0`)
- `404 - Public` (`DU-0`)

## Objective

Create a consistent public-site design system in Paper so every page and post uses the same header and footer as the homepage, while also refining the homepage content order and image treatment.

Mandatory outcomes:
- Shared header across all pages/posts using homepage structure:
  - utility strip
  - branding row
  - main menu
- Shared footer across all pages/posts
- Homepage hero and quick links become image-based
- `Maklumat Pelayanan` and `Maklumat Pelayanan Informasi` use images
- Both maklumat image blocks appear after the headline image
- The image area under the `Melayani...` sentence follows the visual spirit of PN Cibinong and PN Karawang
- Work is executed in `web-cms-design` using Paper MCP

Reference direction:
- `pn-cibinong.go.id`: use as reference for image-led public homepage rhythm and institutional content density
- `pn-karawang.go.id`: use as reference for layered court header, navigation hierarchy, and official information ordering

## Layout Contract

### Shared Header Contract
- Utility strip at the very top
  - left: `{{settings.tagline}}`
  - right: telephone, email, and social links
- Branding row below utility strip
  - logo
  - institutional line
  - `Pengadilan Negeri Tanah Grogot`
- Main menu row below branding row
  - same visual order and spacing pattern as homepage
  - sticky-ready hierarchy maintained in design language

### Shared Footer Contract
- Same footer structure on every public artboard
- Minimum consistent blocks:
  - contact / address
  - statistics / visitor info area
  - APH or related links area
  - footer brand strip styling

### Homepage Content Contract
- `Melayani...` sentence remains the opening headline
- Immediately below that sentence: headline image block
- Immediately after headline image block:
  - `Maklumat Pelayanan` image
  - `Maklumat Pelayanan Informasi` image
- Quick links should use image-backed cards or image-led buttons, not plain text pills

## Phase 1 - Baseline Audit

- [x] Audit current homepage (`DE-0`) as the source-of-truth header/footer system
- [x] Audit current page/post artboards for header/footer inconsistencies
- [x] Capture baseline screenshots for homepage, one listing page, one detail page, and one utility page
- [x] Lock shared header/footer contract before propagation
- [x] Record baseline notes in `.sisyphus/notepads/shared-header-footer-paper-consistency-plan/`:
  - screenshot summary
  - artboards reviewed
  - reference-site cues adopted

## Phase 2 - Homepage Refinement First

- [x] Refine homepage hero section so quick links use image-backed modules
- [x] Add/refine headline image directly below the `Melayani...` sentence
- [x] Place `Maklumat Pelayanan` image immediately after the headline image
- [x] Place `Maklumat Pelayanan Informasi` image immediately after the first maklumat image
- [x] Ensure these image blocks read clearly before downstream homepage modules
- [x] Verify homepage header + footer remain the canonical shared version

## Phase 3 - Shared Header Rollout To All Pages And Posts

- [x] Apply the same header structure from `DE-0` to `DF-0`
- [x] Apply the same header structure from `DE-0` to listing pages:
  - `DG-0`, `DI-0`, `DO-0`, `DP-0`, `DQ-0`, `DR-0`, `DS-0`
- [x] Apply the same header structure from `DE-0` to detail/content pages:
  - `DH-0`, `DK-0`, `DL-0`, `DJ-0`, `DN-0`, `DT-0`
- [x] Apply the same header structure from `DE-0` to support pages:
  - `DM-0`, `DU-0`
- [x] Preserve page-specific body content while replacing only header structure and alignment

## Phase 4 - Shared Footer Rollout To All Pages And Posts

- [ ] Apply the same footer structure from `DE-0` to `DF-0`
- [ ] Apply the same footer structure to all public listing/detail/support artboards
- [ ] Standardize footer spacing, typography, and bottom-strip color treatment
- [ ] Ensure footer content blocks remain readable and consistent at desktop width

## Phase 5 - QA And Consistency Review

- [ ] Check desktop consistency across homepage, static page, one listing page, one detail page, and one support page
- [ ] Verify header order is identical on all public artboards:
  - utility strip
  - branding row
  - main menu
- [ ] Verify footer structure is visually consistent on all public artboards
- [ ] Verify homepage image sequence is correct:
  - headline text
  - headline image
  - maklumat pelayanan image
  - maklumat pelayanan informasi image
- [ ] Capture final screenshots for representative artboards:
  - homepage
  - static page
  - berita detail
  - one listing page
  - one support page

## Completion Criteria

- [ ] All public pages and posts use a consistent homepage-derived header
- [ ] All public pages and posts use a consistent homepage-derived footer
- [ ] Homepage quick links are image-based rather than plain text-only pills
- [ ] Homepage headline image and both maklumat image blocks are in the required order
- [ ] Evidence and rationale are recorded in `.sisyphus/notepads/shared-header-footer-paper-consistency-plan/`, including screenshot notes, reference comparisons, and propagation decisions
