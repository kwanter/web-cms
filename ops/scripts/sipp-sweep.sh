#!/usr/bin/env bash
# Monthly backfill sweep for the previous calendar month (WITA).
#
# `sipp:push` only syncs today → +14 days, so a hearing date keeps whatever it
# had once it leaves that window. The twice-daily cron covers new hearings; this
# sweep re-pushes the dates of the month that just ended so their `para pihak`
# block is filled too (parties only exist on the per-hearing detail page).
#
# Two guards keep it honest:
#   * it sweeps the dates this runner actually mirrored (its own database), not
#     every calendar day — SIPP's listing for a past date without hearings comes
#     back unrecognizable, and those are not failures;
#   * it skips dates older than SWEEP_MAX_AGE_DAYS (default 15), because SIPP
#     stops serving old listings (measured 2026-11-03: 15 days back still
#     validated, 19 days back came back unrecognized).
#
# Runs as `sipprunner` from /etc/cron.d/sipp-sweep. The box keeps UTC while the
# office runs WITA (UTC+8), so cron fires daily at 17:00 UTC and this script
# no-ops unless WITA says it is the 1st.
#
# Usage:
#   sipp-sweep.sh                                   # cron entry point
#   sipp-sweep.sh --force                           # sweep now, whatever the date
#   sipp-sweep.sh --dry-run                         # validate, no production writes
#   SWEEP_LIMIT=2 sipp-sweep.sh --force --dry-run    # smoke test, first 2 dates
set -euo pipefail

RUNNER_DIR="/opt/web-cms-runner"
TZ_WITA="Asia/Makassar"
MAX_AGE_DAYS="${SWEEP_MAX_AGE_DAYS:-15}"

MODE=""
for arg in "$@"; do
  case "$arg" in
    --force | --dry-run) MODE="$MODE $arg" ;;
    *)
      echo "usage: $0 [--force] [--dry-run]" >&2
      exit 2
      ;;
  esac
done

if [[ "$MODE" != *"--force"* ]] && [[ "$(TZ="$TZ_WITA" date +%d)" != "01" ]]; then
  echo "$(TZ="$TZ_WITA" date -Is) not the 1st in WITA; nothing to sweep."
  exit 0
fi

first_this_month="$(TZ="$TZ_WITA" date +%Y-%m-01)"
last_prev_month="$(TZ="$TZ_WITA" date -d "$first_this_month -1 day" +%Y-%m-%d)"
first_prev_month="${last_prev_month:0:7}-01"

apply=(--skip-statistics)
[[ "$MODE" == *"--dry-run"* ]] || apply+=(--apply)

# The runner's mirror knows which dates had hearings; a calendar-day loop would
# also knock on SIPP for days it never listed.
dates=$(/usr/bin/php "$RUNNER_DIR/backend/artisan" tinker --execute="echo implode(' ', DB::table('sipp_schedules')->whereBetween('hearing_date', ['${first_prev_month}', '${last_prev_month}'])->distinct()->orderBy('hearing_date')->pluck('hearing_date')->map(fn (\$d) => substr((string) \$d, 0, 10))->all());" 2>/dev/null | tail -1)

if [[ -z "${dates// /}" ]]; then
  echo "$(TZ="$TZ_WITA" date -Is) no mirrored hearings in ${first_prev_month}..${last_prev_month}; nothing to sweep."
  exit 0
fi

limit="${SWEEP_LIMIT:-0}"
now_epoch="$(date +%s)"
echo "$(TZ="$TZ_WITA" date -Is) sweeping ${first_prev_month}..${last_prev_month} (${apply[*]})${limit:+ limit=$limit} max_age=${MAX_AGE_DAYS}d"

failed=0
done_count=0

for day in $dates; do
  age_days=$(( (now_epoch - $(date -d "$day" +%s)) / 86400 ))

  if [[ "$age_days" -gt "$MAX_AGE_DAYS" ]]; then
    echo "--- $day skipped (${age_days}d old, beyond SIPP retention)"
    continue
  fi

  echo "--- $day"
  if ! "$RUNNER_DIR/sipp-push.sh" --date="$day" "${apply[@]}"; then
    echo "!!! $day failed; continuing"
    failed=$((failed + 1))
  fi

  done_count=$((done_count + 1))
  if [[ "$limit" -gt 0 && "$done_count" -ge "$limit" ]]; then
    echo "limit $limit reached; stopping"
    break
  fi
done

echo "$(TZ="$TZ_WITA" date -Is) sweep complete: ${done_count} date(s) pushed, ${failed} failure(s)"
[[ "$failed" -eq 0 ]]
