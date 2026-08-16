#!/usr/bin/env bash
# Archive a root plan-*.md into docs/archive/<today>/ and stage BOTH sides.
# Born from three rounds (7/8/9) of archiving the copy but forgetting the
# deletion, leaving a duplicate tracked file at repo root.
set -euo pipefail

if [ "${1:-}" = "" ] || [ "${1:-}" = "-h" ]; then
  echo "usage: ops/scripts/archive-plan.sh plan-<name>.md" >&2
  exit 1
fi

PLAN="$1"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if [[ ! "$PLAN" =~ ^plan-.*\.md$ ]]; then
  echo "refusing: '$PLAN' is not a root plan-*.md" >&2
  exit 1
fi
if [ ! -f "$PLAN" ]; then
  echo "not found at repo root: $PLAN" >&2
  exit 1
fi

DEST_DIR="docs/archive/$(date +%F)"
mkdir -p "$DEST_DIR"

# Guard BEFORE mv: no root plan-*.md may already exist anywhere under
# docs/archive/ (date subdirs) — the exact rounds-7/8/9 own-goal.
for dup in plan-*.md; do
  [ -e "$dup" ] || continue
  if git ls-files --error-unmatch "docs/archive/*/$dup" >/dev/null 2>&1; then
    echo "DUPLICATE: $dup exists at root and docs/archive/*/$dup" >&2
    exit 1
  fi
done

# git mv stages the rename (add + delete) atomically.
git mv "$PLAN" "$DEST_DIR/$PLAN"

echo "staged: $PLAN -> $DEST_DIR/$PLAN (remember to commit)"
