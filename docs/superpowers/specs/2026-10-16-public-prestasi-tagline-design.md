# Public Prestasi Tagline Design

## Goal

Make the footer label on the public Prestasi page use the site tagline configured in Pengaturan Umum while retaining the court name.

## Current Behavior

- The Prestasi screen renders `Pengadilan Negeri Tanah Grogot — Melayani dengan Integritas` as a hard-coded string.
- The public settings payload and backend seed use the `tagline` setting key.
- The general settings UI test currently uses `site_tagline`, which does not match the public setting key and is not present in the backend source.

## Design

Use `tagline` as the single setting key. The general settings UI will present this key as “Site Tagline,” keeping its user-facing label while editing the same setting used by the public site.

The shared listing-page helper will optionally fetch the homepage payload only when a page opts in. The Prestasi route will opt in and pass the public `tagline` value to its screen. Other listing pages will not incur an additional homepage request. The Prestasi footer will render the court name followed by the configured tagline; when the tagline is empty, it will render only the court name without a separator.

## Data Flow

`Pengaturan Umum (tagline)` → existing public homepage settings payload → Prestasi listing route → Prestasi screen footer.

## Tests

- Verify the general settings UI labels and edits the canonical `tagline` key.
- Verify the Prestasi screen renders a supplied tagline alongside the court name.
- Verify an empty tagline leaves the court name visible without a dangling separator.
- Verify listing pages that do not opt in retain their existing data flow.

## Scope

Only the general settings label/key alignment and the Prestasi page footer data flow are in scope. No backend schema or setting migration is needed because `tagline` already exists and is included in the public settings payload.
