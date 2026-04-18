# Public Pages Plan

## Scope

This plan covers the public-facing website pages that should be designed after the CMS dashboard.
It translates the PRD into a practical UI/UX and implementation sequence for the frontend.

This plan does not replace the admin panel roadmap. The admin dashboard has already started in Paper.

## Product Goals For The Public Website

- Present PN Tanah Grogot as an official, trustworthy, service-oriented institution.
- Help visitors reach important public information quickly: jadwal sidang, perkara, denda tilang, pengumuman, relaas, and contact/help.
- Surface high-value institutional content: berita, prestasi, maklumat, survei, statistik perkara, and innovation banners.
- Keep navigation flexible so the frontend can follow CMS-managed menus like WordPress.
- Support accessibility, mobile responsiveness, and strong information hierarchy.

## Design Principles

- Formal institutional look, but cleaner and more modern than the current reference site.
- Strong information density with better grouping, spacing, and readability.
- Homepage should feel like a portal, not just a news page.
- Reusable sections should be designed once, then adapted across pages.
- Mobile layouts must preserve fast access to critical service links.

## Shared Frontend System To Design First

These should be treated as shared building blocks before or alongside page work:

1. Header/navigation system
   - top utility bar
   - main menu and submenu behavior
   - search trigger
   - accessibility trigger

2. Homepage content modules
   - hero/banner area
   - application slider
   - tabbed content block
   - case statistics block
   - maklumat image block
   - gallery block
   - RSS/news widgets
   - sidebar cards and slider widgets

3. Content page system
   - page hero/title area
   - breadcrumb
   - article metadata
   - rich content body styling
   - gallery/media embeds
   - related content cards
   - pagination and filters

4. Footer system
   - visitor stats
   - APH links
   - contact details
   - map block
   - copyright/social area

## Page Map

### 1. Homepage / Beranda

Purpose:
- Act as the main public portal and summary of all important services and updates.

Main sections:
- official hero/banner with tagline
- quick access to layanan utama
- aplikasi and inovasi slider
- tabbed berita/pengumuman/relaas block
- jadwal sidang/SIPP block
- maklumat pelayanan images
- statistik perkara visualization
- galeri video/foto teaser
- RSS updates from MA and Badilum
- sidebar with jam kerja, catatan, survei, prestasi, pengumuman singkat, innovation banners
- footer with stats, map, contact, APH links

Data sources:
- `menus`
- `settings`
- `applications`
- `posts`
- `case_statistics`
- `surveys`
- `visitor_stats`
- external RSS
- SIPP integration
- YouTube feed

Priority:
- highest

### 2. Berita Listing Page

Purpose:
- Show all berita in a clear archive page with search/filter support.

Main sections:
- page hero/title
- featured berita card
- list/grid of berita cards
- category or date filter
- pagination
- sidebar or inline widgets for related info

Data sources:
- `posts` where `type_category=berita`

Priority:
- highest

### 3. Single Berita Page

Purpose:
- Display one article with full content, media, and related items.

Main sections:
- breadcrumb
- title and metadata
- author/date/share area
- rich text body
- embedded images/video
- optional synced gallery strip
- related posts

Data sources:
- `posts`
- `post_media`
- `galleries`

Priority:
- highest

### 4. Pengumuman Listing Page

Purpose:
- Separate formal announcements from regular news.

Main sections:
- simple archive layout
- emphasis on date/status
- list cards or table-style rows
- pagination

Data sources:
- `posts` where `type_category=pengumuman`

Priority:
- high

### 5. Relaas Panggilan Sidang Listing Page

Purpose:
- Make formal relaas information easy to browse and scan.

Main sections:
- structured listing view
- keyword search
- date filter if needed
- empty state if no current items

Data sources:
- `posts` where `type_category=relaas`

Priority:
- high

### 6. Lelang Barang dan Jasa Page

Purpose:
- Provide a dedicated page for procurement/lelang announcements.

Main sections:
- intro copy
- active lelang list
- archive list
- CTA for full details/downloads

Data sources:
- `posts` where `type_category=lelang`

Priority:
- medium

### 7. Prestasi Page

Purpose:
- Highlight achievements and institutional credibility.

Main sections:
- headline section
- featured achievement
- supporting achievement cards
- image/document proof area if available

Data sources:
- `posts` where `type_category=prestasi`

Priority:
- medium

### 8. Maklumat Pelayanan Page

Purpose:
- Show official service documents clearly and formally.

Main sections:
- intro and legal context
- maklumat pelayanan publik image viewer
- maklumat pelayanan informasi publik image viewer
- zoom/lightbox interaction

Data sources:
- `settings` for maklumat image paths

Priority:
- high

### 9. Galeri Page

Purpose:
- Central place for photo and video documentation.

Main sections:
- tab switcher or segmented control for Foto / Video
- featured media
- media grid
- video embed cards from YouTube
- optional filter by source or event

Data sources:
- `galleries`
- `posts`
- `post_media`
- YouTube feed

Priority:
- high

### 10. Statistik Perkara Page

Purpose:
- Present transparency data beyond the homepage teaser chart.

Main sections:
- overview summary
- filters by period and case type
- chart view
- table view
- notes/source attribution

Data sources:
- `case_statistics`

Priority:
- high

### 11. Hasil Survei Page

Purpose:
- Provide a deeper public view of SKM, IPK, and SPKP results.

Main sections:
- period summary cards
- score highlights
- explanation text
- link to detailed report/files if available

Data sources:
- `surveys`

Priority:
- medium

### 12. Aplikasi dan Layanan Page

Purpose:
- Aggregate all important external and internal service links in one place.

Main sections:
- grouped application cards
- category filter: Mahkamah Agung / PN / Inovasi Internal / Layanan
- prominent innovation banners

Data sources:
- `applications`

Priority:
- highest

### 13. Search Results Page

Purpose:
- Support the PRD requirement for global keyword search.

Main sections:
- keyword summary
- grouped results by content type
- result cards/rows
- empty state and suggested links

Data sources:
- global search across `posts`, `pages`, and public info modules

Priority:
- high

### 14. Standard Static Page Template

Purpose:
- Reusable layout for pages like Profil Pengadilan, Visi Misi, Struktur Organisasi, Sejarah, Kontak, and other CMS-managed pages.

Main sections:
- breadcrumb
- page title/hero
- rich content body
- table styling
- image and embed support
- optional side navigation for long pages

Data sources:
- `posts` where `post_type=page`

Priority:
- highest

### 15. Jadwal Sidang / Info Sidang Landing Page

Purpose:
- Give users a focused entry point to court schedule information before redirecting or embedding external systems.

Main sections:
- short explanation
- search/action area
- embedded or linked SIPP experience
- support/help CTA

Data sources:
- SIPP integration
- `settings` for supporting text/help

Priority:
- high

### 16. Contact / Hubungi Kami Page

Purpose:
- Provide one clear page for contact details, map, service numbers, and WhatsApp support.

Main sections:
- address and service contacts
- operating hours
- Google Maps embed
- WhatsApp CTA
- social links

Data sources:
- `settings`

Priority:
- medium

### 17. 404 / Error State Page

Purpose:
- Keep broken links from feeling untrusted or abandoned.

Main sections:
- institutional message
- links back to homepage, search, and important services

Data sources:
- static

Priority:
- medium

## Recommended Design Order In Paper

### Phase 1: Core Public Experience

1. Homepage / Beranda
2. Standard Static Page Template
3. Berita Listing Page
4. Single Berita Page
5. Aplikasi dan Layanan Page

Reason:
- these establish the design system and the most reused patterns

### Phase 2: High-Need Public Information Pages

6. Statistik Perkara Page
7. Maklumat Pelayanan Page
8. Galeri Page
9. Search Results Page
10. Jadwal Sidang / Info Sidang Landing Page

Reason:
- these pages support the strongest public-service requirements in the PRD

### Phase 3: Supporting Archive / Trust Pages

11. Pengumuman Listing Page
12. Relaas Panggilan Sidang Listing Page
13. Lelang Barang dan Jasa Page
14. Prestasi Page
15. Hasil Survei Page
16. Contact / Hubungi Kami Page
17. 404 / Error State Page

Reason:
- these complete the information architecture after the main traffic paths are solved

## Artboards To Create In Paper

Recommended Paper artboard names:

- `Homepage - Public`
- `Page Template - Static`
- `Berita - Listing`
- `Berita - Detail`
- `Aplikasi - Listing`
- `Statistik Perkara`
- `Maklumat Pelayanan`
- `Galeri - Foto Video`
- `Search - Results`
- `Jadwal Sidang - Landing`
- `Pengumuman - Listing`
- `Relaas - Listing`
- `Lelang - Listing`
- `Prestasi - Listing`
- `Survei - Results`
- `Hubungi Kami`
- `404 - Public`

## Reusable Components To Standardize While Designing

- primary header
- mobile header
- mega/submenu pattern
- breadcrumb
- hero banner
- quick-link cards
- content archive card
- featured article card
- tab switcher
- application slider card
- innovation banner card
- statistic chart panel
- survey score card
- sidebar info card
- document/maklumat viewer card
- gallery card
- footer block

## Frontend Data Dependencies By Priority

Must be stable first:

1. `menus`
2. `settings`
3. `posts`
4. `applications`
5. `post_media`

Can be integrated after core layout is ready:

6. `case_statistics`
7. `surveys`
8. `visitor_stats`
9. RSS feeds
10. YouTube feed
11. SIPP integration

## Suggested Build Strategy

1. Finalize shared public design language from homepage first.
2. Build a reusable page template before making many unique pages.
3. Reuse one content archive system for berita, pengumuman, relaas, lelang, and prestasi.
4. Reuse one rich content detail system for berita and CMS pages.
5. Add external integrations only after the static layout and loading states are defined.
6. Treat sidebar widgets as modular blocks so homepage and subpages can share them selectively.

## Immediate Next Design Tasks

If we continue in order, the best next screens are:

1. `Homepage - Public`
2. `Page Template - Static`
3. `Berita - Listing`
4. `Berita - Detail`
5. `Aplikasi - Listing`
