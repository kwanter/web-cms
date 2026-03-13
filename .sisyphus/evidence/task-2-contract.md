## Title
- Fixed string: `Pengadilan Negeri Tanah Grogot` (no variations, translations, or abbreviations allowed).

## Logo
- Must use the official PN Tanah Grogot logo asset defined by the agency; do not ship placeholders or temporary imagery until the CMS exposes the sanctioned file.
- Resolution order: primary desktop/hero logo → responsive/mobile variant (same official asset scaled) → fallback to the same official SVG; do not introduce alternate icons.
### Blockers
- No implementation files or settings module exist yet to expose logo keys or asset metadata, so the order policy remains a design contract until the CMS surfaces the official assets (per Task 1 discovery).

## Tagline
- Source card: derived directly from `settings.tagline`; do not fabricate new text.
- If `settings.tagline` is empty, null, or only whitespace, hide the tagline row entirely instead of rendering a placeholder.

## Menu
- Keep the current dynamic hierarchy semantics tied to the `menus` relation (fields: `parent_id`, `label`, `url`, `order`, `menu_location`, etc.) described in the PRD Section 6; the contract insists on plumbing that data rather than inventing a new IA tree.

## Non-goals
- No implementation or scaffolding work (code, components, routes) is part of this contract; it merely documents the behavioral guards for once the frontend exists.
- Avoid rewriting menu information architecture, inventing additional sections, or diverging from the documented `menus` schema.
