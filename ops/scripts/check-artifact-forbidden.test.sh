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
echo secret > "${TMP}/dirty/.env"
echo secret > "${TMP}/dirty/.envrc"
( cd "${TMP}/dirty" && tar czf "${TMP}/dirty.tar.gz" . && zip -qr "${TMP}/dirty.zip" . )
if bash "${GUARD}" "${TMP}/dirty.tar.gz"; then echo "FAIL: dirty tar.gz passed" >&2; exit 1; fi
if bash "${GUARD}" "${TMP}/dirty.zip"; then echo "FAIL: dirty zip passed" >&2; exit 1; fi

mkdir -p "${TMP}/dirty-dir/app" "${TMP}/dirty-dir/.env"
echo x > "${TMP}/dirty-dir/app/index.php"
echo secret > "${TMP}/dirty-dir/.env/credentials.txt"
( cd "${TMP}/dirty-dir" && tar czf "${TMP}/dirty-dir.tar.gz" . && zip -qr "${TMP}/dirty-dir.zip" . )
if bash "${GUARD}" "${TMP}/dirty-dir.tar.gz"; then echo "FAIL: dirty-dir tar.gz passed" >&2; exit 1; fi
if bash "${GUARD}" "${TMP}/dirty-dir.zip"; then echo "FAIL: dirty-dir zip passed" >&2; exit 1; fi

for artifact in public/hot "public/hot 2" storage/app/temp/download.zip storage/framework/sessions/session public/storage/media/upload.jpg; do
  mkdir -p "${TMP}/runtime/$(dirname "${artifact}")"
  echo x > "${TMP}/runtime/${artifact}"
  ( cd "${TMP}/runtime" && zip -qr "${TMP}/runtime.zip" . )
  if bash "${GUARD}" "${TMP}/runtime.zip"; then echo "FAIL: ${artifact} passed" >&2; exit 1; fi
  rm -rf "${TMP}/runtime" "${TMP}/runtime.zip"
done

mkdir -p "${TMP}/media/backend/public/storage"
cp "${SCRIPT_DIR}/../bootstrap/storage-htaccess.txt" "${TMP}/media/backend/public/storage/.htaccess"
( cd "${TMP}/media" && tar czf "${TMP}/media.tar.gz" . && zip -qr "${TMP}/media.zip" . )
bash "${GUARD}" "${TMP}/media.tar.gz"
bash "${GUARD}" "${TMP}/media.zip"

for artifact in public/storage/shell.php public/storage/posts/a.jpg public/storage/.htaccess.bak; do
  mkdir -p "${TMP}/media-dirty/$(dirname "${artifact}")"
  echo x > "${TMP}/media-dirty/${artifact}"
  ( cd "${TMP}/media-dirty" && zip -qr "${TMP}/media-dirty.zip" . )
  if bash "${GUARD}" "${TMP}/media-dirty.zip"; then echo "FAIL: ${artifact} passed" >&2; exit 1; fi
  rm -rf "${TMP}/media-dirty" "${TMP}/media-dirty.zip"
done

mkdir -p "${TMP}/media-link/public"
ln -s ../storage/app/public "${TMP}/media-link/public/storage"
( cd "${TMP}/media-link" && tar czf "${TMP}/media-link.tar.gz" . && zip -yqr "${TMP}/media-link.zip" . )
if bash "${GUARD}" "${TMP}/media-link.tar.gz"; then echo "FAIL: public/storage symlink tar.gz passed" >&2; exit 1; fi
if bash "${GUARD}" "${TMP}/media-link.zip"; then echo "FAIL: public/storage symlink zip passed" >&2; exit 1; fi
rm -rf "${TMP}/media-link" "${TMP}/media-link.tar.gz" "${TMP}/media-link.zip"

echo "check-artifact-forbidden tests OK"
