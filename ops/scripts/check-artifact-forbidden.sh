#!/usr/bin/env bash
# Shared forbidden-file guard for release + bootstrap artifacts.
# Usage: check-artifact-forbidden.sh <archive.tar.gz|archive.zip>
set -euo pipefail

archive="${1:?usage: check-artifact-forbidden.sh <archive.tar.gz|archive.zip>}"

forbidden='(^|/)\.env$|(^|/)\.env\.[^/]+$|(^|/)\.envrc$|(^|/)\.git/|(^|/)\.ssh/|(^|/)storage/app/(private|updates|backups|testing)/|(^|/)storage/framework/testing/|(^|/)storage/logs/[^/]*\.log$|(^|/)tests/|(^|/)[^/]+\.pem$|(^|/)[^/]+\.key$|(^|/)id_rsa(\.pub)?$|(^|/)phpunit\.xml(\.dist)?$|(^|/)\.phpunit\.cache/'

case "${archive}" in
    *.tar.gz) listing="$(tar tzf "${archive}")" ;;
    *.zip)    listing="$(unzip -Z1 "${archive}")" ;;
    *) echo "Unsupported archive type: ${archive}" >&2; exit 2 ;;
esac

if printf '%s\n' "${listing}" | grep -vE '(^|/)\.env\.example$' | grep -E "${forbidden}"; then
    echo "Forbidden files found in $(basename "${archive}")" >&2
    exit 1
fi

echo "Forbidden-file check OK: $(basename "${archive}")"
