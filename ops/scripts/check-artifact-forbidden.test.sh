#!/usr/bin/env bash
# Synthetic archive tests for check-artifact-forbidden.sh.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GUARD="${SCRIPT_DIR}/check-artifact-forbidden.sh"

TMP="$(mktemp -d)"
trap 'rm -rf "${TMP}"' EXIT

mkdir -p "${TMP}/clean/app"
echo x > "${TMP}/clean/app/index.php"
echo x > "${TMP}/clean/.env.example"
( cd "${TMP}/clean" && tar czf "${TMP}/clean.tar.gz" . && zip -qr "${TMP}/clean.zip" . )
bash "${GUARD}" "${TMP}/clean.tar.gz"
bash "${GUARD}" "${TMP}/clean.zip"

mkdir -p "${TMP}/dirty/app"
echo x > "${TMP}/dirty/app/index.php"
echo secret > "${TMP}/dirty/.env.local"
( cd "${TMP}/dirty" && tar czf "${TMP}/dirty.tar.gz" . && zip -qr "${TMP}/dirty.zip" . )
if bash "${GUARD}" "${TMP}/dirty.tar.gz"; then echo "FAIL: dirty tar.gz passed" >&2; exit 1; fi
if bash "${GUARD}" "${TMP}/dirty.zip"; then echo "FAIL: dirty zip passed" >&2; exit 1; fi

echo "check-artifact-forbidden tests OK"
