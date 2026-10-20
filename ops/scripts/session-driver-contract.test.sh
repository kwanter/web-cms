#!/usr/bin/env bash
# The operator confirmed file-backed sessions; never infer a different store.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

for file in ops/cpanel.env.template backend/.env.example; do
    if ! grep -qx 'SESSION_DRIVER=file' "$ROOT_DIR/$file"; then
        printf 'FAIL: %s must retain the operator-confirmed SESSION_DRIVER=file\n' "$file" >&2
        exit 1
    fi
done
if ! grep -Fq "'SESSION_DRIVER=file'" "$ROOT_DIR/docker/backend/entrypoint.sh"; then
    printf 'FAIL: Docker first-boot configuration must use SESSION_DRIVER=file\n' >&2
    exit 1
fi
if ! grep -Fq 'SESSION_DRIVER must be file' "$ROOT_DIR/ops/scripts/cpanel-preflight.sh"; then
    printf 'FAIL: preflight must pin the confirmed session driver independently of cache and queue\n' >&2
    exit 1
fi
bash "$ROOT_DIR/ops/scripts/cpanel-preflight.test.sh"
printf 'PASS: file session-driver contract, independent cache/queue, and CMS host preflight\n'
