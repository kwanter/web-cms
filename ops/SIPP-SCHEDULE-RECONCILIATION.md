# SIPP Schedule Reconciliation

## Contract

One schedule is stored for each trimmed case number and hearing date. Case-code
matching ignores letter case while retaining source spelling for display. Changes to
time, agenda, courtroom or party information update the existing database record.
Reconciliation permanently deletes absent records, including inactive leftovers,
only for dates covered by complete validated snapshots. Other dates are untouched.

The existing `rows_deactivated` / `deactivated_count` response fields and run
metadata remain backward compatible in name; new runs use these counters for
permanent deletions. Historical runs retain their original deactivation meaning.

Invalid rows, conflicting duplicate case/date entries, mismatched dates, failed
requests and incomplete pagination do not authorize deletion. Identical repeated
entries are collapsed. API and office push payloads use the same repository rules;
client-provided external IDs are not authoritative.

## Staged rollout for existing installations

Do not run a production cleanup or migration without operator approval and a
verified database backup. These instructions do not grant deployment approval.

1. Inspect the database with `php artisan sipp:schedule-duplicates`. This command
   only reads; it exits nonzero when duplicate case/date keys or invalid legacy
   keys remain. Surrounding whitespace, blank case numbers and missing dates
   block the migration too. Rows without a date require a separately approved
   source-backed correction; they cannot be repaired by a dated snapshot.
   Capitalization variants are grouped consistently by the application and the
   report. Conflicting variants in one snapshot are rejected instead of choosing
   arbitrary content. Nonstandard accented case codes require source-backed
   operator correction if MySQL's accent-insensitive collation reports conflicts.
2. If duplicates exist, stage the reconciliation application code before applying
   the new index migration. Do not use a release path that automatically migrates
   before the required repairs; arrange a separately approved maintenance window.
3. For each reported date, fetch a fresh complete SIPP snapshot and reconcile that
   date. Dates outside today's rolling window require explicit single-date repair
   through the admin selected-date action. For push-only hosting, send a complete
   validated snapshot for that date from the office runner/import path; never
   declare a failed date successful or omit pages from its payload.
4. Run the read-only report again. The report must be clean before applying the
   `2026_10_22_000001_enforce_sipp_schedule_case_date_unique` migration.
5. Check admin/public schedules, integration-run status and repeat the same sync.
   Record counts must stay stable; time/agenda changes must update the same row.

The migration refuses to choose a survivor or delete legacy duplicates. A failure
message names the report command and repair requirement. Migration rollback only
removes the index; it cannot restore records deleted by reconciliation. Restore
the verified backup for data recovery.

## Completeness and failure handling

- API pages must provide a valid data list and integer `page`, `per_page`,
  `total`, and `total_pages` metadata. Page count, size and total must remain
  stable across requests, and the fetched row count must equal the total.
  The real SIPP API returns `total=0`, `total_pages=0`, `page=1` for an empty
  day; this is valid with an empty data list. More than ten pages is a failed
  attempt, not a truncated successful snapshot.
- HTML fallback is only reconcilable when every data row is recognized and the
  advertised total agrees with the parsed rows. Nonempty tables without an
  advertised total are rejected. Multi-page HTML is not silently
  accepted as a complete day; use the JSON API for those dates.
- An explicit valid empty result deletes schedules for that date. A missing data
  field, unrelated HTML or a contradictory empty marker is not an empty result.
- Pull and push writes share the synchronization lock and database transactions.
  A busy import returns 409; retry later instead of bypassing the lock.
- The deprecated `sync()` upsert-only path does not hold the whole-run lock, but
  uses the same per-date write lock and row locks. It cannot authorize deletion.
- Public caches are invalidated after committed changes.
