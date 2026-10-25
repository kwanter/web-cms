# Header option A

## Approved behavior

The operator selected the red single-row mockup and approved implementation.
The court emblem and complete two-line identity share the main row with desktop
navigation and actions. The contact/social strip remains above it. This replaces
only the earlier SK 127 split-header presentation, not other homepage sections.

Institutional red `#9a2109` preserves the approved identity. Restrained gold
marks navigation and the contact action. Existing Source Sans 3 keeps labels
readable and consistent with the public site. Compact emblem sizing removes
unused header height without hiding the institution name. Energy 1, rhythm 1,
motion 1. No new images or certification claims are supplied.

Below 1400px, the existing disclosure drawer replaces desktop navigation. Below
769px, search and contact actions appear inside the drawer rather than crowding
the court identity. Existing dropdown controls and keyboard behavior remain.

## Optional logos and operator setup

The data-only migration
`2026_10_25_000001_add_optional_header_logo_settings` initializes public settings
`wbk_logo` and `wbbm_logo` as empty strings, without overwriting existing values.
It does not change any database table structure or SIPP schedule data.

After applying the migration through the approved deployment process, open CMS
Settings, General. Choose each supplied institutional image through the existing
media library picker, or leave the field empty. Clearing a field removes that
logo. Do not use an image to imply a status the institution has not confirmed.

The Chrome mapper validates and resolves the supplied media paths. `UtilityBar`
places independent client-only `IntegrityLogo` images next to social links.
An empty or unsafe value produces no element. A failed image removes itself;
changing its source restores normal rendering. No fallback or empty logo slot is
rendered. No wire endpoint or authentication contract changed.

## Verification evidence

- RED: focused frontend tests failed for the missing unified row, optional image
  rendering and media picker controls. Backend initialization test failed because
  the empty public setting rows did not exist.
- GREEN: 22 focused frontend tests passed. The complete frontend suite passed
  143 files and 1,415 tests. Typecheck, ESLint, validation build, client-boundary
  checks and ISR inventory passed.
- Backend: 1,495 tests passed with 8,137 assertions; Pint and PHPStan passed.
  Tests used the configured in-memory SQLite database, not production.
- Browser: the running source copy was checked at 1920, 1440, 1400, 1399, 1280,
  1024, 768, 390 and 320 CSS pixels after layout settled. Document scroll width
  equalled client width, and brand/navigation bounds did not overlap.
- Main header height: 98px including border on desktop, 90px on phone.
- Desktop dropdown: click opened the submenu; Escape closed it.
- Mobile drawer: click opened it; search and contact links were visible;
  Escape closed it and focus returned to the menu button.
- Absent production logo settings produced no logo placeholders in the browser.
  Tests exercised each individual logo, both logos, unsafe/blank sources,
  failed image removal, replacement recovery, and migration idempotency.
- Screenshots of desktop and phone were visually inspected. Browser reported
  no console errors in the exercised flows; development warnings remained.

## Delivery gate

- Hard gate PASS: full institution identity retained, real emblem reused,
  no invented certifications, empty and failed logo cases tested, visible
  controls retain accessible names and existing keyboard interactions.
- Purpose gate PASS: single row removes the unused identity tier, compact
  typography preserves navigation space, amber identifies the contact action.
- Liveliness PASS: institutional red and real emblem preserve court identity;
  energy/rhythm/motion remain deliberately restrained for public services.
- Craftsmanship PASS: tests and build passed, nine responsive widths checked,
  dropdown/disclosure interactions exercised, and screenshots inspected.

## Release boundary

This is a verified source change, not a production deployment. The validation
build is not a deployable release artifact. Existing ZIPs are not rebuilt by
this task. Production database updates, manual phpMyAdmin preparation, release
packaging, push and deployment remain separate actions. No production logo
setting or database was modified during verification.
