#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PREFLIGHT="$ROOT_DIR/ops/scripts/cpanel-preflight.sh"
TEMP_DIR="$(mktemp -d)"
ENV_FILE="$TEMP_DIR/.env"
trap 'rm -rf "$TEMP_DIR"' EXIT

write_env() {
    local cms_frontend_url="$1"
    local stateful_domains="$2"
    local session_domain="$3"
    local session_cookie="${4:-web-cms-admin-session}"

    cat > "$ENV_FILE" <<EOF
PUBLIC_DISK_ROOT=/tmp/cpanel-preflight-public
SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=database
APP_DEBUG=false
APP_ENV=production
APP_KEY=base64:test-key-placeholder
DB_CONNECTION=mysql
API_SHARED_SECRET=test-shared-secret-value-long-enough
SESSION_SECURE_COOKIE=true
UPDATER_ENABLED=true
LOG_CHANNEL=daily
TRUSTED_PROXIES=127.0.0.1
FRONTEND_URL=https://pn-tanahgrogot.go.id
APP_URL=https://api.pn-tanahgrogot.go.id
CMS_FRONTEND_URL=$cms_frontend_url
CMS_API_URL=https://admin-api.pn-tanahgrogot.go.id
SESSION_DOMAIN=$session_domain
SESSION_COOKIE=$session_cookie
SANCTUM_STATEFUL_DOMAINS=$stateful_domains
UPDATER_NODE_RESTART_COMMAND=
UPDATER_SMOKE_BASE_URL=https://pn-tanahgrogot.go.id
UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER=Pengadilan Negeri Tanah Grogot
UPDATER_V2_VERIFY_STATIC_ASSET_PATH=/assets/pn-tanah-grogot-logo.png
UPDATER_V2_NONCE_CACHE_STORE=database
UPDATER_V2_NONCE_SESSION_HMAC_KEY=cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
EOF
}

run_preflight() {
    local exit_code=0
    PREFLIGHT_OUTPUT="$(bash "$PREFLIGHT" "$ENV_FILE" 2>&1)" || exit_code=$?
    PREFLIGHT_EXIT_CODE="$exit_code"
}

assert_contains() {
    local expected="$1"
    if [[ "$PREFLIGHT_OUTPUT" != *"$expected"* ]]; then
        printf 'FAIL: expected preflight output to contain: %s\n' "$expected" >&2
        printf '%s\n' "$PREFLIGHT_OUTPUT" >&2
        exit 1
    fi
}

assert_rejected() {
    local expected="$1"
    if [[ "$PREFLIGHT_EXIT_CODE" -eq 0 ]]; then
        printf 'FAIL: expected preflight to reject: %s\n' "$expected" >&2
        printf '%s\n' "$PREFLIGHT_OUTPUT" >&2
        exit 1
    fi
    assert_contains "$expected"
}

assert_template_contains() {
    local file="$1"
    local expected="$2"
    if ! grep -Fq "$expected" "$file"; then
        printf 'FAIL: expected %s to contain: %s\n' "$file" "$expected" >&2
        exit 1
    fi
}

write_env \
    'https://admin.pn-tanahgrogot.go.id' \
    'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
    ''
run_preflight
[[ "$PREFLIGHT_EXIT_CODE" -eq 0 ]] || {
    printf 'FAIL: valid CMS auth origins were rejected\n%s\n' "$PREFLIGHT_OUTPUT" >&2
    exit 1
}
assert_contains 'CMS_FRONTEND_URL is set'
assert_contains 'SANCTUM_STATEFUL_DOMAINS includes the CMS frontend host'
assert_contains 'SANCTUM_STATEFUL_DOMAINS includes the CMS API host'
assert_contains 'SESSION_DOMAIN is unset (host-only CMS session cookies)'
assert_contains 'SESSION_COOKIE uses the CMS-specific cookie name'
assert_contains 'CMS_API_URL targets the single-level CMS API'
assert_contains 'UPDATER_SMOKE_BASE_URL targets the public frontend'

write_env '' \
    'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
    ''
run_preflight
assert_rejected 'CMS_FRONTEND_URL must be an HTTPS origin'

write_env 'http://admin.pn-tanahgrogot.go.id' \
    'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
    ''
run_preflight
assert_rejected 'CMS_FRONTEND_URL must be an HTTPS origin'

write_env 'https://admin.pn-tanahgrogot.go.id/cms' \
    'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
    ''
run_preflight
assert_rejected 'CMS_FRONTEND_URL must be an HTTPS origin without a path'

write_env 'https://admin.pn-tanahgrogot.go.id' \
    'pn-tanahgrogot.go.id,api.pn-tanahgrogot.go.id' \
    ''
run_preflight
assert_rejected 'SANCTUM_STATEFUL_DOMAINS must include the CMS frontend host'

write_env 'https://admin.pn-tanahgrogot.go.id' \
    'admin.pn-tanahgrogot.go.id' \
    ''
run_preflight
assert_rejected 'SANCTUM_STATEFUL_DOMAINS must include the CMS API host'

write_env 'https://admin.pn-tanahgrogot.go.id' \
    'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
    '.pn-tanahgrogot.go.id'
run_preflight
assert_rejected 'SESSION_DOMAIN must not cover the public frontend host'

write_env 'https://admin.pn-tanahgrogot.go.id' \
    'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
    '.admin.pn-tanahgrogot.go.id'
run_preflight
assert_rejected 'SESSION_DOMAIN must cover the CMS API host'

write_env 'https://admin.pn-tanahgrogot.go.id' \
    'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
    '' \
    'web-cms-session'
run_preflight
assert_rejected 'SESSION_COOKIE must be web-cms-admin-session; legacy cookie names are not accepted'

while IFS='|' read -r key value expected; do
    write_env 'https://admin.pn-tanahgrogot.go.id' \
        'admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id' \
        ''
    python3 - "$ENV_FILE" "$key" "$value" <<'PY'
import sys
from pathlib import Path
path, key, value = sys.argv[1:]
p = Path(path)
p.write_text('\n'.join(key + '=' + value if line.startswith(key + '=') else line for line in p.read_text().splitlines()) + '\n')
PY
    run_preflight
    assert_rejected "$expected"
done <<'EOF'
CMS_API_URL|https://api.pn-tanahgrogot.go.id|CMS_API_URL must target an isolated single-level HTTPS CMS API origin
CMS_API_URL|https://api.admin.pn-tanahgrogot.go.id|CMS_API_URL must target an isolated single-level HTTPS CMS API origin
CMS_API_URL|http://admin-api.pn-tanahgrogot.go.id|CMS_API_URL must target an isolated single-level HTTPS CMS API origin
APP_URL|https://admin-api.pn-tanahgrogot.go.id|APP_URL must identify the public API outside the CMS host family
APP_URL|https://api.admin.pn-tanahgrogot.go.id|APP_URL must identify the public API outside the CMS host family
UPDATER_SMOKE_BASE_URL|https://api.pn-tanahgrogot.go.id|UPDATER_SMOKE_BASE_URL must match FRONTEND_URL
UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER||UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER must be configured
UPDATER_V2_VERIFY_STATIC_ASSET_PATH|/api/v1/health|UPDATER_V2_VERIFY_STATIC_ASSET_PATH must use the public logo asset
UPDATER_V2_NONCE_CACHE_STORE|file|UPDATER_V2_NONCE_CACHE_STORE must be database
UPDATER_V2_NONCE_SESSION_HMAC_KEY||UPDATER_V2_NONCE_SESSION_HMAC_KEY must be configured
SESSION_DRIVER|database|SESSION_DRIVER must be file
CACHE_STORE|redis|CACHE_STORE must be file or database
QUEUE_CONNECTION|file|QUEUE_CONNECTION must be database
EOF

template_output="$(bash "$PREFLIGHT" "$ROOT_DIR/ops/cpanel.env.template" 2>&1 || true)"
if [[ "$template_output" != *'CMS_FRONTEND_URL is set (https://admin.pn-tanahgrogot.go.id)'* ]]; then
    printf 'FAIL: cPanel env template does not satisfy the CMS frontend origin preflight\n%s\n' \
        "$template_output" >&2
    exit 1
fi

assert_template_contains "$ROOT_DIR/backend/.env.example" \
    'CMS_FRONTEND_URL=http://localhost:3000'
assert_template_contains "$ROOT_DIR/docker/backend/.env.docker.example" \
    'CMS_FRONTEND_URL=http://localhost:3000'
assert_template_contains "$ROOT_DIR/docker/backend/entrypoint.sh" \
    'printf '\''%s\n'\'' "CMS_FRONTEND_URL=${CMS_FRONTEND_URL}"'
docker_compose_cms_origins=$(grep -Fc 'CMS_FRONTEND_URL: http://localhost:3000' "$ROOT_DIR/docker-compose.yml" || true)
if [[ "$docker_compose_cms_origins" -ne 2 ]]; then
    printf 'FAIL: expected docker-compose backend and queue services to receive CMS_FRONTEND_URL\n' >&2
    exit 1
fi

printf 'PASS: cPanel preflight enforces CMS auth-origin alignment\n'
