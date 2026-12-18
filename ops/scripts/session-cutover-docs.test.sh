#!/usr/bin/env bash
# Documentation contract only: this script never revokes sessions or deploys.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CANONICAL="$ROOT_DIR/ops/CPANEL_DEPLOYMENT.md"

require_text() {
    local file="$1" pattern="$2"
    if ! grep -Fq -- "$pattern" "$file"; then
        printf 'FAIL: %s must document: %s\n' "${file#"$ROOT_DIR/"}" "$pattern" >&2
        exit 1
    fi
}

for file in ops/ENVIRONMENT.md ops/DEPLOYMENT.md; do
    require_text "$ROOT_DIR/$file" 'CMS origin isolation cutover'
    require_text "$ROOT_DIR/$file" 'SESSION_DRIVER=file'
    require_text "$ROOT_DIR/$file" 'backend/.env'
    require_text "$ROOT_DIR/$file" '#cms-origin-isolation-cutover'
done

for file in ops/ENVIRONMENT.md ops/DEPLOYMENT.md ops/CPANEL_DEPLOYMENT.md; do
    if grep -Eq '^SESSION_COOKIE=web-cms-session$|^SESSION_DOMAIN=\.pn-tanahgrogot\.go\.id$|^SESSION_DOMAIN=\.admin\.pn-tanahgrogot\.go\.id$|^SANCTUM_STATEFUL_DOMAINS=.*(test\.pn-tanahgrogot\.go\.id|,api\.pn-tanahgrogot\.go\.id)|response sets the `web-cms-session`' "$ROOT_DIR/$file"; then
        printf 'FAIL: %s contains an active legacy/public session configuration example\n' "$file" >&2
        exit 1
    fi
done

while IFS= read -r pattern; do
    require_text "$CANONICAL" "$pattern"
done <<'EOF'
## CMS origin isolation cutover
OPERATOR_APPROVAL_REQUIRED
SESSION_REVOCATION_APPROVED
config("session.driver")
config("session.files")
realpath(
DirectoryIterator
isLink()
unlink(
personal_access_tokens
web-cms-session
XSRF-TOKEN
web-cms-admin-session
.admin.pn-tanahgrogot.go.id
admin-api.pn-tanahgrogot.go.id
host-only
forced CMS re-login
translation only after browser verification
Never restore revoked session IDs
no active updater nonce
CMS_API_URL
NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL
UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER
EOF

printf 'PASS: cutover documentation requires independent approval and driver-aware session revocation\n'
