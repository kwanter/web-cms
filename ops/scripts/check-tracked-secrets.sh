#!/usr/bin/env bash
# Tracked-file secret gate. Fails when a .sql file outside the reviewed
# schema directories carries credential-shaped material, or when a known
# dump filename is tracked.
#
# Usage:
#   check-tracked-secrets.sh            # scan tracked files
#   check-tracked-secrets.sh --staged   # scan staged files only
#   check-tracked-secrets.sh --self-test
#
# Bash 3.2 compatible: macOS ships 3.2, so no mapfile and no empty-array
# expansion under `set -u`.
set -euo pipefail

fail() { printf '[secrets-gate] %s\n' "$1" >&2; exit 1; }

SCRIPT_PATH=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")

is_dump_name() {
  case "$1" in
    database-updated.sql|database-updated*.sql|cms-export.sql|*.sql.dump|*.dump.sql|*.sql.gz|*.sql.bak) return 0 ;;
    *) return 1 ;;
  esac
}

is_reviewed_sql_dir() {
  case "$1" in
    ops/sql/*|backend/database/migrations/*|database/migrations/*) return 0 ;;
    *) return 1 ;;
  esac
}

content_has_secret() {
  local path="$1" source="$2"
  local pattern='\$2[aby]\$|\$argon2|AIzaSy[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----'

  if [ "$source" = "--staged" ]; then
    git grep -I -q --cached -E "$pattern" -- "$path" 2>/dev/null
  else
    git grep -I -q -E "$pattern" -- "$path" 2>/dev/null
  fi
}

scan_paths() {
  local source="${1:-}" path checked=0

  while IFS= read -r path; do
    [ -n "$path" ] || continue
    checked=$((checked + 1))

    if is_dump_name "$path"; then
      fail "credential dump is tracked: $path"
    fi

    case "$path" in
      *.sql)
        if ! is_reviewed_sql_dir "$path"; then
          if content_has_secret "$path" "$source"; then
            fail "credential-shaped content in tracked SQL: $path"
          fi
        fi ;;
    esac
  done < <(
    if [ "$source" = "--staged" ]; then
      git diff --cached --name-only --diff-filter=ACMR
    else
      git ls-files
    fi
  )

  printf '[secrets-gate] scanned %s path(s)\n' "$checked"
}

self_test() {
  local tmp
  tmp=$(mktemp -d)
  trap "rm -rf '$tmp'" EXIT

  git -C "$tmp" init -q
  printf 'CREATE TABLE x (id int);\n' > "$tmp/schema.sql"
  git -C "$tmp" add schema.sql
  (cd "$tmp" && bash "$SCRIPT_PATH") || fail "self-test: clean schema flagged"

  printf 'INSERT INTO users VALUES (1,"$2y$12$abcdefghijklmnopqrstuv");\n' > "$tmp/database-updated.sql"
  git -C "$tmp" add database-updated.sql
  if (cd "$tmp" && bash "$SCRIPT_PATH" >/dev/null 2>&1); then
    fail "self-test: dump was not flagged"
  fi

  printf '[secrets-gate] self-test passed\n'
}

case "${1:-}" in
  --self-test) self_test ;;
  --staged) scan_paths --staged ;;
  "") scan_paths ;;
  *) fail "unknown argument: $1" ;;
esac
