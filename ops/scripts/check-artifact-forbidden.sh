#!/usr/bin/env bash
# Shared forbidden-file guard for release + bootstrap artifacts.
# Usage: check-artifact-forbidden.sh <archive.tar.gz|archive.zip>
set -euo pipefail

archive="${1:?usage: check-artifact-forbidden.sh <archive.tar.gz|archive.zip>}"

# File-anchored alternatives accept an optional trailing slash so a
# directory entry (e.g. `tar tzf` listing `./.env/`) is caught too, not just
# files nested under it (`./.env/credentials.txt` matches the `(^|/)` prefix
# of the next path segment already, but the directory entry itself needs the
# trailing `/` to match).
forbidden='(^|/)\.env/?$|(^|/)\.env\.[^/]+/?$|(^|/)\.envrc/?$|(^|/)\.git/|(^|/)\.ssh/|(^|/)storage/app/(private|updates|backups|testing|temp)/|(^|/)storage/framework/(testing|sessions)/[^/]+|(^|/)public/hot[^/]*$|(^|/)public/storage(/|$)|(^|/)storage/logs/[^/]*\.log$|(^|/)tests/|(^|/)[^/]+\.pem/?$|(^|/)[^/]+\.key/?$|(^|/)id_rsa(\.pub)?/?$|(^|/)phpunit\.xml(\.dist)?/?$|(^|/)\.phpunit\.cache/'

case "${archive}" in
    *.tar.gz) listing="$(tar tzf "${archive}")" ;;
    *.zip)    listing="$(unzip -Z1 "${archive}")" ;;
    *) echo "Unsupported archive type: ${archive}" >&2; exit 2 ;;
esac

# Exact paths that may ship despite a broader forbidden rule: the env template
# and the public-disk hardening file (directory entry plus .htaccess only).
allowed='(^|/)\.env\.example$|(^|/)public/storage/?$|(^|/)public/storage/\.htaccess$'

if printf '%s\n' "${listing}" | grep -vE "${allowed}" | grep -E "${forbidden}"; then
    echo "Forbidden files found in $(basename "${archive}")" >&2
    exit 1
fi

echo "Forbidden-file check OK: $(basename "${archive}")"
