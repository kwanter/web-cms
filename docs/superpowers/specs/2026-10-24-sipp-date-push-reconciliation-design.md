# SIPP Date-Scoped Push Reconciliation — Design

**Status:** Implemented and locally verified; production operations require separate approval

**Date:** 2026-10-24

**Verification:** 1,493 backend tests passed (8,132 assertions), including 36
snapshot/command tests. Pint and PHPStan passed. No production push, migration,
deployment, or unique-index SQL execution was performed.

## Goal

Safely reconcile duplicate SIPP schedule keys for explicitly selected hearing
dates when production hosting cannot reach the SIPP server. Fetch authoritative
data from the office network and send it through the existing authenticated
production import endpoint.

## User decisions

- Use the office-network pusher rather than a direct SQL duplicate deletion.
- Process one explicit hearing date per command invocation.
- Default to a production dry run; require `--apply` to send data to production.
- Do not apply a valid-but-empty snapshot automatically. Stop and require a
  separate operator decision because an empty snapshot would delete every
  production schedule for that date.
- The office PC can be prepared by IT to run PHP 8.3+ and the backend runner.
- Do not run a production push or database migration as part of implementation.

## Design

### Command behavior

Extend the existing `sipp:push` office command with a date-scoped mode using
`--date=YYYY-MM-DD`.

- Preserve the existing rolling-window behavior when `--date` is omitted so
  the scheduled runner remains compatible.
- In date-scoped mode, call the existing `SippSyncService::syncDate()` for only
  the requested date. Reuse its API pagination, HTML fallback, row validation,
  and completeness checks; do not implement a second SIPP fetcher.
- Without `--apply`, report the requested date and validated row count, and do
  not call the production import endpoint. Local staging may be updated by the
  existing sync service; production remains unchanged.
- With `--apply`, push only after the requested date is reported successful and
  its snapshot is non-empty. Do not run or push case statistics in date-scoped
  mode.
- Reject invalid dates, failed or incomplete fetches, conflicting duplicate
  source rows, and empty snapshots before sending any production request.
- Require the existing production target and Sanctum push token. Never print or
  persist the token in logs or the date report.

### Import and data integrity

Send exactly one date and its complete validated rows to the existing
`POST /api/v1/admin/sipp-schedules/import` endpoint. The existing importer
validates the payload and applies the date reconciliation in a transaction under
the SIPP synchronization lock. Identical source duplicates are normalized;
conflicting entries are rejected.

The importer upserts the authoritative source rows and permanently deletes
existing production rows for that date that are absent from the snapshot. Other
dates are untouched. A database backup is the recovery path; this command does
not provide a data rollback.

### Operational flow

1. The operator supplies one date from the duplicate report.
2. Run the command without `--apply` and inspect the result. A failed,
   incomplete, conflicting, or empty snapshot is not eligible for production
   import.
3. After separately confirming that the date and source snapshot are correct,
   run the same date with `--apply`.
4. Review the import response and rerun the read-only duplicate report before
   proceeding to the next date.
5. Do not apply the unique index until all duplicate and invalid-key reports are
   clean.

The hosting-side selected-date fetch is not the fallback for a push-only
installation. The date-scoped command runs on the office PC, where SIPP is
reachable, and pushes only to the production CMS API.

## Safety boundaries

- The command must never choose a surviving production row by `id`, timestamp,
  or arbitrary ordering.
- No hand-written `DELETE` or `UPDATE` SQL is part of this design.
- Empty snapshots require stopping; an explicit empty-date deletion flow is out
  of scope and requires a separate operator decision.
- A failed or incomplete date must never be included in a production payload.
- The implementation must not run migrations, alter the production schema, or
  trigger a production push.
- A later unique-index SQL/migration is a separate operation gated on a clean
  report and explicit operator approval.

## Alternatives considered

1. **Recommended — one explicit date per pusher invocation.** Limits each
   production reconciliation to one reviewed date, reuses existing validation,
   and is easy to resume after a failure.
2. **A file or batch of dates.** Reduces operator repetition but increases the
   blast radius and creates partial-progress handling across independent date
   transactions. Deferred until single-date behavior is proven.
3. **Delete all but `MIN(id)` or `MAX(id)` with SQL.** Rejected because the
   aggregate report does not show whether duplicate rows have different valid
   times, agendas, courtrooms, or party data; this can silently discard the
   authoritative schedule.

## Verification

- Extend `backend/tests/Feature/SippPushCommandTest.php` to prove:
  - date mode uses only the requested date and never pushes statistics;
  - the default mode makes no production import request;
  - `--apply` sends only a complete, validated, non-empty snapshot;
  - invalid, failed, incomplete, empty, or conflicting snapshots make no
    production import request;
  - rolling-window behavior remains unchanged when `--date` is absent.
- Run the focused command tests, the backend test suite, Pint, and Larastan.
- Manually review the diff and have a reviewer check that no arbitrary survivor
  selection or unguarded production write was introduced.

## Acceptance criteria

- A single-date dry run cannot mutate production schedules.
- A single-date apply cannot run unless the date is valid and the fetched
  snapshot is complete, non-empty, and conflict-free.
- The production payload contains only the explicitly requested date.
- The existing rolling schedule push and statistics push remain unchanged for
  existing callers.
- The command does not execute migrations or modify schema.
- The operator can identify the target date and fetched row count before
  deciding to run with `--apply`.
