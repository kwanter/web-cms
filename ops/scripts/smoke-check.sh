#!/usr/bin/env bash

set -euo pipefail

BASE_URL="${1:?Usage: $0 https://example.com}"

check_url() {
  local url="$1"
  local label="$2"
  local status

  status="$(curl -k -sS -o /dev/null -w "%{http_code}" "$url")"

  if [[ "$status" -ge 400 ]]; then
    echo "Smoke check failed for $label: $url returned $status" >&2
    exit 1
  fi

  echo "OK  $label ($status)"
}

check_url "$BASE_URL/" "homepage"
check_url "$BASE_URL/admin/login" "admin login"
check_url "$BASE_URL/api/v1/public/navigation" "navigation api"
check_url "$BASE_URL/api/v1/public/homepage" "homepage api"
check_url "$BASE_URL/api/v1/public/jadwal-sidang" "jadwal sidang api"

if ! curl -k -sS "$BASE_URL/api/v1/public/homepage" | grep -q '"integrations"'; then
  echo "Smoke check failed: homepage payload is missing integrations." >&2
  exit 1
fi

echo "Smoke checks completed successfully."
