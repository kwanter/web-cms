#!/usr/bin/env bash
# Ask the hosting app to recycle its Next.js workers after a release extract.
#
# The account cannot restart LiteSpeed (root-only), so this is the app-level
# equivalent: terminate the workers, let LiteSpeed spawn them again with the
# newly extracted .next.
#
# Usage:
#   ops/scripts/restart-app.sh            # restart now
#   ops/scripts/restart-app.sh --dry-run  # list workers, signal nothing
set -euo pipefail

HOST="${RESTART_HOST:-https://api.pn-tanahgrogot.go.id}"
TOKEN_FILE="${RESTART_TOKEN_FILE:-$HOME/.config/web-cms/restart-token}"
ENDPOINT="${HOST%/}/ops-restart-app.php"

if [[ ! -r "$TOKEN_FILE" ]]; then
  echo "ERROR: restart token not found at $TOKEN_FILE" >&2
  echo "       Provision it on the server (~/.restart-app.token, chmod 600) and copy it here." >&2
  exit 1
fi

query=""
if [[ "${1:-}" == "--dry-run" ]]; then
  query="?dry_run=1"
fi

curl --fail-with-body -sS -X POST \
  -H "X-Restart-Token: $(cat "$TOKEN_FILE")" \
  "${ENDPOINT}${query}"
echo
