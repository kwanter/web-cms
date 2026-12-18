#!/usr/bin/env bash
# cpanel-preflight.sh — cPanel deploy gate for Web CMS
#
# Validates the configs and conditions that actually matter for cPanel
# shared hosting (no SSH, no symlinks, no systemd/supervisor). Run on the
# build host before packaging, or use as a checklist when an operator
# provisions a fresh cPanel install.
#
# The legacy scripts (config-audit.sh, env-validator.sh, mysql-health-check.sh)
# validate Apache/systemd/supervisor configs and are VPS-scoped — do NOT
# use them as the cPanel gate. See ops/DEPLOYMENT.md "cPanel preflight".
#
# Exit codes:
#   0 — All checks passed
#   1 — Critical issue found
#   2 — Warning found
#
# Usage:
#   bash ops/scripts/cpanel-preflight.sh [path/to/backend/.env]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/../../backend" && pwd)"
ENV_FILE="${1:-$BACKEND_DIR/.env}"

# Detect public_html-all-in layout: when index.php at script grandparent references
# src/vendor/autoload.php, we're inside a public_html-all-in install rather than
# the standard backend/public/. That changes which checks apply.
PUBLIC_HTML_LAYOUT=0
if [ -f "$BACKEND_DIR/../index.php" ] && grep -q "src/vendor/autoload.php" "$BACKEND_DIR/../index.php" 2>/dev/null; then
  PUBLIC_HTML_LAYOUT=1
  PUBLIC_HTML_DIR="$(cd "$BACKEND_DIR/.." && pwd)"
fi

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
NC='\033[0m'

fail=0
warn=0

fail() { echo -e "${RED}FAIL${NC} $1"; fail=1; }
ok()   { echo -e "${GREEN}OK${NC}   $1"; }
warn() { echo -e "${YELLOW}WARN${NC} $1"; warn=1; }

echo "==> cPanel deploy preflight"
echo "==> Backend: $BACKEND_DIR"
echo "==> Env:     $ENV_FILE"
echo

# 1. PUBLIC_DISK_ROOT must be set (no storage:link on cPanel)
if grep -q '^PUBLIC_DISK_ROOT=' "$ENV_FILE" 2>/dev/null; then
    val=$(grep '^PUBLIC_DISK_ROOT=' "$ENV_FILE" | cut -d= -f2-)
    if [ -n "$val" ]; then
        ok "PUBLIC_DISK_ROOT is set ($val)"
    else
        fail "PUBLIC_DISK_ROOT is set but empty"
    fi
else
    fail "PUBLIC_DISK_ROOT not set in $ENV_FILE (cPanel has no symlinks — required for media storage)"
fi

# 2. Operator-confirmed sessions are file-backed. App cache and queue have
# independent capabilities; nonce rate limits use their own database store.
session_driver=$(grep '^SESSION_DRIVER=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ "$session_driver" = file ]; then
    ok "SESSION_DRIVER=file (operator-confirmed; backend/.env is the source of truth)"
else
    fail "SESSION_DRIVER must be file; changing the confirmed production store requires separate approval"
fi
cache_store=$(grep '^CACHE_STORE=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
case "$cache_store" in
    file|database) ok "CACHE_STORE uses a supported single-server store" ;;
    *) fail "CACHE_STORE must be file or database" ;;
esac
queue_connection=$(grep '^QUEUE_CONNECTION=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ "$queue_connection" = database ]; then
    ok "QUEUE_CONNECTION=database"
else
    fail "QUEUE_CONNECTION must be database"
fi

# 3. APP_DEBUG must be false
if grep -q '^APP_DEBUG=false' "$ENV_FILE"; then
    ok "APP_DEBUG=false"
else
    fail "APP_DEBUG not false (cPanel prod must hide error details)"
fi

# 4. APP_ENV must be production
if grep -q '^APP_ENV=production' "$ENV_FILE"; then
    ok "APP_ENV=production"
else
    fail "APP_ENV not production"
fi

# 5. APP_KEY must be set (not empty)
appkey=$(grep '^APP_KEY=' "$ENV_FILE" 2>/dev/null | cut -d= -f2-)
if [ -n "$appkey" ] && [ "$appkey" != "" ]; then
    ok "APP_KEY is set (length: ${#appkey})"
else
    fail "APP_KEY is empty — generate with 'php artisan key:generate --force'"
fi

# 6. Database connection must be MySQL (SQLite only for local testing)
dbconn=$(grep '^DB_CONNECTION=' "$ENV_FILE" 2>/dev/null | cut -d= -f2-)
if [ "$dbconn" = "mysql" ]; then
    ok "DB_CONNECTION=mysql"
else
    fail "DB_CONNECTION=${dbconn:-<unset>} (expected 'mysql' for cPanel production)"
fi

# 7. API_SHARED_SECRET must be set and reasonably long
secret=$(grep '^API_SHARED_SECRET=' "$ENV_FILE" 2>/dev/null | cut -d= -f2-)
if [ -n "$secret" ] && [ "${#secret}" -ge 32 ]; then
    ok "API_SHARED_SECRET is set (length: ${#secret})"
elif [ -n "$secret" ]; then
    warn "API_SHARED_SECRET is set but short (length: ${#secret}, recommend >= 32)"
else
    fail "API_SHARED_SECRET is not set (frontend cannot sign API requests without it)"
fi

# 8. SESSION_SECURE_COOKIE must be true on cPanel (HTTPS only)
ssc=$(grep '^SESSION_SECURE_COOKIE=' "$ENV_FILE" 2>/dev/null | cut -d= -f2-)
if [ "$ssc" = "true" ]; then
    ok "SESSION_SECURE_COOKIE=true"
else
    warn "SESSION_SECURE_COOKIE=${ssc:-<unset>} (cPanel runs HTTPS — should be 'true')"
fi

# 9. UPDATER_ENABLED should be true (so the in-app updater can install)
up=$(grep '^UPDATER_ENABLED=' "$ENV_FILE" 2>/dev/null | cut -d= -f2-)
if [ "$up" = "true" ]; then
    ok "UPDATER_ENABLED=true (in-app updater active)"
elif [ "$up" = "false" ]; then
    warn "UPDATER_ENABLED=false (in-app updater disabled — releases must be uploaded manually)"
else
    warn "UPDATER_ENABLED=${up:-<unset>} (expected 'true' for cPanel)"
fi

# 10. LOG_CHANNEL should be daily (prevent disk-quota exhaustion)
lc=$(grep '^LOG_CHANNEL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2-)
if [ "$lc" = "daily" ]; then
    ok "LOG_CHANNEL=daily (rotating, quota-safe)"
elif [ "$lc" = "single" ] || [ "$lc" = "stack" ]; then
    fail "LOG_CHANNEL=${lc} (unbounded single-file log — can exhaust cPanel disk quota)"
else
    warn "LOG_CHANNEL=${lc:-<unset>} (recommend 'daily' for shared hosting)"
fi

# 11. TRUSTED_PROXIES should be set when a proxy/CDN fronts this host
# (|| true: grep exits 1 on a missing line and set -euo pipefail would abort
# the script before the warn fires — same latent issue in older checks)
tp=$(grep '^TRUSTED_PROXIES=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ -n "$tp" ]; then
    ok "TRUSTED_PROXIES is set ($tp)"
else
    warn "TRUSTED_PROXIES is unset — if a proxy/CDN fronts this host, rate limiting collapses to one shared IP bucket (platform-wide login lockout)"
fi

# 12. Public and CMS frontend origins must remain distinct
feu=$(grep '^FRONTEND_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ -n "$feu" ]; then
    ok "FRONTEND_URL is set ($feu)"
else
    fail "FRONTEND_URL is unset — public canonical and preview URLs require the public frontend origin"
fi

cms_feu=$(grep '^CMS_FRONTEND_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
cms_host=""
if [[ "$cms_feu" =~ ^https://([[:alnum:].-]+)(:[0-9]+)?/?$ ]]; then
    cms_host="${BASH_REMATCH[1]}"
    ok "CMS_FRONTEND_URL is set ($cms_feu)"
else
    fail "CMS_FRONTEND_URL must be an HTTPS origin without a path, credentials, query, or fragment"
fi

public_host=""
if [[ "$feu" =~ ^https?://([[:alnum:].-]+)(:[0-9]+)?/?$ ]]; then
    public_host="${BASH_REMATCH[1]}"
fi

stateful_domains=$(grep '^SANCTUM_STATEFUL_DOMAINS=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
domain_list_contains() {
    local list=",$1,"
    local host="$2"
    [[ "$list" == *",$host,"* ]]
}

domain_covers_host() {
    local domain="$1"
    local host="$2"
    [[ "$host" == "$domain" || "$host" == *".$domain" ]]
}

# Backend identities are origins only. Never publish office-runner instructions
# for APP_URL: the public API deliberately rejects all CMS/token-import routes.
cms_api_url=$(grep '^CMS_API_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
cms_api_host=""
if [[ "$cms_api_url" =~ ^https://([[:alnum:].-]+)(:[0-9]+)?/?$ ]] \
    && [ -n "$public_host" ] && domain_covers_host "$public_host" "${BASH_REMATCH[1]}" \
    && [ "${BASH_REMATCH[1]}" != "$public_host" ] \
    && [ "${BASH_REMATCH[1]}" != "api.$public_host" ] \
    && [ "${BASH_REMATCH[1]}" != "$cms_host" ] \
    && { [ -z "$cms_host" ] || ! domain_covers_host "$cms_host" "${BASH_REMATCH[1]}"; }; then
    cms_api_host="${BASH_REMATCH[1]}"
    ok "CMS_API_URL targets the single-level CMS API ($cms_api_url)"
else
    fail "CMS_API_URL must target an isolated single-level HTTPS CMS API origin"
fi

if [ -n "$cms_host" ]; then
    if domain_list_contains "$stateful_domains" "$cms_host"; then
        ok "SANCTUM_STATEFUL_DOMAINS includes the CMS frontend host"
    else
        fail "SANCTUM_STATEFUL_DOMAINS must include the CMS frontend host '$cms_host'"
    fi
fi
if [ -n "$cms_api_host" ]; then
    if domain_list_contains "$stateful_domains" "$cms_api_host"; then
        ok "SANCTUM_STATEFUL_DOMAINS includes the CMS API host"
    else
        fail "SANCTUM_STATEFUL_DOMAINS must include the CMS API host '$cms_api_host'"
    fi
fi

session_domain=$(grep '^SESSION_DOMAIN=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
cookie_domain="${session_domain#.}"

if [ -z "$cookie_domain" ] || [ "$cookie_domain" = "null" ]; then
    ok "SESSION_DOMAIN is unset (host-only CMS session cookies)"
elif [ -n "$public_host" ] && domain_covers_host "$cookie_domain" "$public_host"; then
    fail "SESSION_DOMAIN must not cover the public frontend host '$public_host'"
elif [ -n "$cms_api_host" ] && ! domain_covers_host "$cookie_domain" "$cms_api_host"; then
    fail "SESSION_DOMAIN must cover the CMS API host '$cms_api_host' (or be left empty for host-only cookies)"
else
    ok "SESSION_DOMAIN covers the CMS API host and excludes the public host"
fi

session_cookie=$(grep '^SESSION_COOKIE=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ "$session_cookie" = "web-cms-admin-session" ]; then
    ok "SESSION_COOKIE uses the CMS-specific cookie name"
else
    fail "SESSION_COOKIE must be web-cms-admin-session; legacy cookie names are not accepted"
fi

app_url=$(grep '^APP_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [[ "$app_url" =~ ^https://([[:alnum:].-]+)(:[0-9]+)?/?$ ]] \
    && [ -n "$public_host" ] && [ "${BASH_REMATCH[1]}" = "api.$public_host" ] \
    && [ "${BASH_REMATCH[1]}" != "$cms_api_host" ] \
    && ! domain_covers_host "$cms_host" "${BASH_REMATCH[1]}"; then
    ok "APP_URL retains the public API identity"
else
    fail "APP_URL must identify the public API outside the CMS host family"
fi

if [ "$up" = "true" ]; then
    smoke=$(grep '^UPDATER_SMOKE_BASE_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
    if [ -n "$feu" ] && [ "${smoke%/}" = "${feu%/}" ] && [[ "$smoke" == https://* ]]; then
        ok "UPDATER_SMOKE_BASE_URL targets the public frontend"
    else
        fail "UPDATER_SMOKE_BASE_URL must match FRONTEND_URL, not an API origin"
    fi
    marker=$(grep '^UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
    if [ -z "$marker" ] || [ "$marker" = '""' ] || [[ "$marker" == *CHANGE_ME* ]]; then
        fail "UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER must be configured and verified against the real homepage"
    else
        ok "UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER is configured; verify the served homepage during rehearsal"
    fi
    asset=$(grep '^UPDATER_V2_VERIFY_STATIC_ASSET_PATH=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
    if [ "$asset" = '/assets/pn-tanah-grogot-logo.png' ]; then
        ok "UPDATER_V2_VERIFY_STATIC_ASSET_PATH uses the public logo asset"
    else
        fail "UPDATER_V2_VERIFY_STATIC_ASSET_PATH must use the public logo asset"
    fi
    nonce_cache=$(grep '^UPDATER_V2_NONCE_CACHE_STORE=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
    if [ "$nonce_cache" = database ]; then
        ok "UPDATER_V2_NONCE_CACHE_STORE=database"
    else
        fail "UPDATER_V2_NONCE_CACHE_STORE must be database while the updater is enabled"
    fi
    nonce_key=$(grep '^UPDATER_V2_NONCE_SESSION_HMAC_KEY=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
    if [ -z "$nonce_key" ] || [[ "$nonce_key" == CHANGE_ME* ]]; then
        fail "UPDATER_V2_NONCE_SESSION_HMAC_KEY must be configured while the updater is enabled"
    else
        ok "UPDATER_V2_NONCE_SESSION_HMAC_KEY is configured"
    fi
fi

# 13. Timezone in config must be Asia/Makassar (court is in East Kalimantan)
# This is a config value, not env — we check the source.
configfile="$BACKEND_DIR/config/app.php"
if grep -qE "'timezone'\s*=>\s*'Asia/Makassar'" "$configfile"; then
    ok "config/app.php timezone = Asia/Makassar (WITA, +08:00)"
else
    tz=$(grep -E "'timezone'" "$configfile" | head -1)
    fail "config/app.php timezone is NOT Asia/Makassar — found: $tz (court is in East Kalimantan / WITA)"
fi

# 14. Updater must NOT call storage:link (the cPanel installer would silently fail)
installer="$BACKEND_DIR/app/Services/Updater/ReleaseInstaller.php"
if [ -f "$installer" ] && grep -qE "['\"]storage:link['\"]" "$installer"; then
    fail "ReleaseInstaller still references storage:link — design uses PUBLIC_DISK_ROOT (no symlink)"
else
    ok "ReleaseInstaller does not call storage:link (no-symlink design intact)"
fi

# 15. Log rotation retention must be bounded
# (|| true: the days line does not contain "daily", so a chained grep used to
# exit 1 and set -euo pipefail aborted the whole script here — every run)
days=$(grep -E "'days'\s*=>" "$BACKEND_DIR/config/logging.php" | head -1 || true)
if [ -n "$days" ]; then
    ok "Log rotation configured (retention bounded)"
else
    warn "Could not verify log rotation retention"
fi

# 16. UPDATER_NODE_RESTART_COMMAND should be empty (cPanel — restart via UI)
nrc=$(grep '^UPDATER_NODE_RESTART_COMMAND=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)
if [ -z "$nrc" ]; then
    ok "UPDATER_NODE_RESTART_COMMAND is empty (Node app restarted from cPanel UI — safer)"
elif [ "$nrc" != "true" ] && [ "$nrc" != "false" ]; then
    warn "UPDATER_NODE_RESTART_COMMAND='$nrc' set — must be in the source allowlist (ReleaseInstaller::ALLOWED_NODE_RESTART_COMMANDS) to be honored"
fi

# 17. public_html-all-in layout checks
if [ "$PUBLIC_HTML_LAYOUT" = "1" ]; then
    echo "  -- public_html-all-in layout detected ($PUBLIC_HTML_DIR) --"

    # 15a. Root .htaccess blocks src/ and sensitive files
    if [ -f "$PUBLIC_HTML_DIR/.htaccess" ] && grep -q "RewriteRule \^src/" "$PUBLIC_HTML_DIR/.htaccess" 2>/dev/null; then
        ok "Root .htaccess blocks /src/"
    else
        fail "Root .htaccess missing or doesn't block /src/ (CRITICAL: source leak)"
    fi

    # 15b. Defense-in-depth: src/.htaccess denies access
    if [ -f "$BACKEND_DIR/.htaccess" ] && grep -qi "Require all denied\|Deny from all" "$BACKEND_DIR/.htaccess"; then
        ok "src/.htaccess denies direct access (defense-in-depth)"
    else
        fail "src/.htaccess missing or doesn't deny access (defense-in-depth)"
    fi

    # 15c. PUBLIC_DISK_ROOT points into public_html storage (not into src)
    pdr=$(grep '^PUBLIC_DISK_ROOT=' "$ENV_FILE" 2>/dev/null | cut -d= -f2-)
    case "$pdr" in
        */public_html/storage|*/public_html/storage/)
            ok "PUBLIC_DISK_ROOT points to public_html/storage (web-accessible)"
            ;;
        *)
            fail "PUBLIC_DISK_ROOT='$pdr' must point inside public_html/storage for public_html layout"
            ;;
    esac

    # 15d. index.php at public_html root must exist and reference src/
    if [ -f "$PUBLIC_HTML_DIR/index.php" ] && grep -q "src/vendor/autoload.php" "$PUBLIC_HTML_DIR/index.php"; then
        ok "public_html/index.php routes to src/"
    else
        fail "public_html/index.php missing or doesn't reference src/vendor/autoload.php"
    fi
fi

echo
if [ "$fail" -eq 1 ]; then
    echo -e "${RED}==> cPanel preflight FAILED ($fail critical, $warn warnings)${NC}"
    exit 1
elif [ "$warn" -eq 1 ]; then
    echo -e "${YELLOW}==> cPanel preflight passed with warnings ($warn warnings)${NC}"
    exit 0
else
    echo -e "${GREEN}==> cPanel preflight OK${NC}"
    exit 0
fi
