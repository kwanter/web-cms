# Homepage Hearing Schedule Party Line Breaks

## Goal

Show each party on its own line in hearing-schedule cards on the homepage, so
party names do not occupy a single excessively wide line.

## Current Behavior

The SIPP ingestion boundary converts `<br>` variants in party summaries into
newline characters (`\n`) in `SippPartyText::normalize()`. The hearing schedule
detail dialog already displays those newlines with `white-space: pre-line`.
Homepage schedule cards render the same plain-text value, but
`.schedule-card__parties` currently uses `white-space: nowrap`, so line breaks
are collapsed and the summary is ellipsized.

## Design

Update only the homepage schedule-card party text styling to preserve newline
characters using `white-space: pre-line`. Remove the single-line overflow and
ellipsis behavior so the entries render on separate lines and long names can
wrap naturally within the card.

Keep party summaries as plain text. Do not render untrusted source markup as
HTML, add an API transformation, or change the schedule detail dialog.

## Acceptance Criteria

- A summary containing newline characters renders each party on a separate
  line in the homepage schedule card.
- Long party names wrap within the card instead of forcing a single wide line.
- Text remains rendered as escaped React text; no raw HTML rendering is added.
- The schedule detail dialog and schedule API behavior remain unchanged.

## Verification

- Add or update a frontend component test proving newline-separated party text
  is represented as multiple visible lines in the card.
- Run the focused frontend test, frontend typecheck, and frontend test suite.
