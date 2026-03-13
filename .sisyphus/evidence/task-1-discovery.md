# Task 1 Discovery

## Header Files
- Source: `public-pages-plan.md` (lines 26-57) lists the shared header/navigation building blocks (utility bar, mega menu, search, accessibility trigger) but the repository currently holds only documentation (PDF and Markdown) and no header implementation file.
- Status: header markup/nav logic is still in discovery phase; there is no concrete file path or component tree to inspect yet.

## Menu Source
- Source: `public-pages-plan.md` (Page Map data sources, lines 82-90) ties the homepage/menu to the `menus` collection, and the PRD `Section 6 — Database Schema` (lines 208-265) defines a `menus` table with `parent_id`, `label`, `url`, `order`, and `menu_location` fields.
- Status: the menu source remains conceptual; no backend or frontend files exist in the repo to render or seed `menus` yet.

## Settings Source
- Source: `prd.md` (lines 211-214) defines a `settings` table storing keys such as `tagline`, `wa_number`, `theme_color`, `footer_contact`, `footer_aph_links`, `footer_map_embed`, `office_hours_text`, `sidebar_notes`, and Maklumat image paths.
- Status: only the requirements document captures these settings; there is no `settings` module, config file, or data loader checked in the workspace.

## Logo Resolution Order
- Observations: neither Markdown file states how the logo assets should fall back (primary vs. responsive). The general homepage map describes a hero/banner (public-pages-plan lines 64-80) but references only the official tagline and quick links, not a concrete logo order.
- Blocker: until the CMS implements `settings` keys for logos or the frontend defines hero assets, we cannot derive an authoritative resolution order; this needs clarification before coding.

## Runtime URL
- Runtime: the PRD refers to the public site as PN Tanah Grogot and uses `admin.pn-tanahgrogot.go.id` for the CMS entry point (lines 117-118), so the published frontend is expected at `https://pn-tanahgrogot.go.id`.
- Local run command (placeholder): `npm run dev` (anticipated once the Next.js frontend described in `prd.md` Section 7 is scaffolded).

## Verification
- `rg -n "Header Files|Menu Source|Settings Source|Logo Resolution Order|Runtime URL" .sisyphus/evidence/task-1-discovery.md`
