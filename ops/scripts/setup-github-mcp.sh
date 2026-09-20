#!/usr/bin/env bash
# setup-github-mcp.sh — Add the official GitHub MCP server to zcode
#
# Configures zcode (~/.zcode/cli/config.json) to talk to the official
# GitHub MCP server using a Personal Access Token (PAT) sourced from
# ~/.zcode/exa.env. The PAT is NEVER echoed, NEVER written to
# config.json, and NEVER committed (config.json's "mcp.servers.github"
# entry uses an env-loaded stdio wrapper).
#
# Idempotent: re-running updates the entry in place.
#
# Prerequisites:
#   - zcode installed and ~/.zcode/cli/config.json exists
#   - A GitHub PAT set as GITHUB_TOKEN in ~/.zcode/exa.env
#   - npx available (Node 20+)
#
# Usage:
#   bash ops/scripts/setup-github-mcp.sh                 # auto-detect paths
#   bash ops/scripts/setup-github-mcp.sh --check         # verify only
#   bash ops/scripts/setup-github-mcp.sh --remove       # undo

set -euo pipefail

ZCODE_CONFIG="${ZCODE_CONFIG:-$HOME/.zcode/cli/config.json}"
ZCODE_ENV_FILE="${ZCODE_ENV_FILE:-$HOME/.zcode/exa.env}"
GITHUB_MCP_PACKAGE="@modelcontextprotocol/server-github"

usage() {
    cat <<'EOF'
Usage: setup-github-mcp.sh [options]

Options:
  --check    Verify the github MCP entry is configured correctly. Exit 0 if OK.
  --remove   Remove the github MCP entry from zcode config.
  --help     Show this help.

Env vars (optional):
  ZCODE_CONFIG    Path to zcode config (default: ~/.zcode/cli/config.json)
  ZCODE_ENV_FILE  Path to env file holding GITHUB_TOKEN (default: ~/.zcode/exa.env)
EOF
}

# ── arg parsing ──────────────────────────────────────────────────────
ACTION="install"
case "${1:-}" in
    "")        ACTION="install" ;;
    --check)   ACTION="check" ;;
    --remove)  ACTION="remove" ;;
    --help|-h) usage; exit 0 ;;
    *)         echo "Unknown option: $1" >&2; usage; exit 2 ;;
esac

# ── helpers ──────────────────────────────────────────────────────────
die() { echo "ERROR: $*" >&2; exit 1; }
ok()  { echo "OK    $*"; }
warn(){ echo "WARN  $*"; }

read_git_token() {
    # Source the env file silently (set -a exports all vars, then we unset
    # to keep this script's env clean). Validate format but never echo.
    if [ ! -f "$ZCODE_ENV_FILE" ]; then
        die "Env file not found: $ZCODE_ENV_FILE. Set GITHUB_TOKEN there first."
    fi
    local perms
    perms=$(stat -f "%Lp" "$ZCODE_ENV_FILE" 2>/dev/null || stat -c "%a" "$ZCODE_ENV_FILE" 2>/dev/null)
    if [ "$perms" != "600" ] && [ "$perms" != "400" ]; then
        warn "Env file $ZCODE_ENV_FILE has mode $perms; recommend 600. Tightening now."
        chmod 600 "$ZCODE_ENV_FILE"
    fi
    set -a
    # Dynamic path; contents are operator-controlled.
    # shellcheck disable=SC1090
    . "$ZCODE_ENV_FILE"
    set +a
    if [ -z "${GITHUB_TOKEN:-}" ]; then
        die "GITHUB_TOKEN is not set in $ZCODE_ENV_FILE"
    fi
    if [[ ! "$GITHUB_TOKEN" =~ ^(ghp_|github_pat_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]+$ ]]; then
        die "GITHUB_TOKEN does not look like a GitHub token (expected prefix: ghp_/github_pat_/gho_/ghu_/ghs_/ghr_)"
    fi
    # Never echo $GITHUB_TOKEN — only confirm length and prefix for diagnostics.
    echo "GITHUB_TOKEN found (length: ${#GITHUB_TOKEN}, prefix: ${GITHUB_TOKEN:0:4}...)"
}

require_zcode_config() {
    if [ ! -f "$ZCODE_CONFIG" ]; then
        die "zcode config not found: $ZCODE_CONFIG. Set ZCODE_CONFIG or install zcode."
    fi
    if ! python3 -c "import json; json.load(open('$ZCODE_CONFIG'))" 2>/dev/null; then
        die "zcode config is not valid JSON: $ZCODE_CONFIG"
    fi
}

# ── actions ──────────────────────────────────────────────────────────
do_install() {
    require_zcode_config
    read_git_token

    # Build the stdio wrapper entry. The wrapper sources the env file
    # and exec's the npx-launched MCP server, which reads GITHUB_TOKEN.
    local wrapper='set -a; source '"$ZCODE_ENV_FILE"'; set +a; exec npx -y '"$GITHUB_MCP_PACKAGE"
    local new_block
    new_block=$(python3 - <<PYEOF
import json
from collections import OrderedDict
cfg_path = "$ZCODE_CONFIG"
with open(cfg_path) as f: cfg = json.load(f, object_pairs_hook=OrderedDict)
servers = cfg["mcp"]["servers"]
servers.pop("github", None)  # idempotent: remove any existing entry
entry = OrderedDict([
    ("type", "stdio"),
    ("command", "bash"),
    ("args", ["-lc", "$wrapper"]),
    ("enabled", True),
])
new_servers = OrderedDict()
inserted = False
for name, c in servers.items():
    if name > "github" and not inserted:
        new_servers["github"] = entry; inserted = True
    new_servers[name] = c
if not inserted: new_servers["github"] = entry
cfg["mcp"]["servers"] = new_servers
with open(cfg_path, "w") as f: json.dump(cfg, f, indent=2); f.write("\n")
print("WROTE")
PYEOF
    )
    [ "$new_block" = "WROTE" ] || die "Failed to update $ZCODE_CONFIG"

    ok "Added 'github' MCP entry to $ZCODE_CONFIG"
    ok "Token sourced from $ZCODE_ENV_FILE (never written to config)"
    echo
    echo "Next steps:"
    echo "  1. Restart zcode (or use /mcp to reload)."
    echo "  2. Try: 'List my GitHub repos' or 'Show open issues in kwanter/web-cms'."
    echo "  3. If tools fail with 401, your PAT is missing scopes — see docs/dev/zcode-github-mcp.md."
}

do_check() {
    require_zcode_config
    if [ -f "$ZCODE_ENV_FILE" ]; then
        local perms
        perms=$(stat -f "%Lp" "$ZCODE_ENV_FILE" 2>/dev/null || stat -c "%a" "$ZCODE_ENV_FILE" 2>/dev/null)
        if [ "$perms" = "600" ] || [ "$perms" = "400" ]; then
            ok "Env file mode $perms: $ZCODE_ENV_FILE"
        else
            warn "Env file mode $perms (recommend 600): $ZCODE_ENV_FILE"
        fi
        if grep -q "^export GITHUB_TOKEN=" "$ZCODE_ENV_FILE" 2>/dev/null; then
            ok "GITHUB_TOKEN is set in $ZCODE_ENV_FILE"
        else
            warn "GITHUB_TOKEN not found in $ZCODE_ENV_FILE"
        fi
    else
        warn "Env file missing: $ZCODE_ENV_FILE"
    fi
    local state
    # Capture stdout; tolerate non-zero exit (missing = exit 1).
    state=$(python3 -c "
import json
with open('$ZCODE_CONFIG') as f: cfg = json.load(f)
gh = cfg.get('mcp', {}).get('servers', {}).get('github')
if gh is None:
    print('MISSING')
elif not gh.get('enabled', False):
    print('DISABLED')
elif gh.get('type') == 'stdio' and any('source' in a or 'exa.env' in a for a in gh.get('args', [])):
    print('OK')
else:
    print('WRONG_TYPE')
" 2>/dev/null) || true
    case "$state" in
        OK) ok "github MCP entry present in $ZCODE_CONFIG (stdio, env-sourced)"; exit 0 ;;
        MISSING)   warn "github MCP entry: not configured. Run: bash ops/scripts/setup-github-mcp.sh"; exit 1 ;;
        DISABLED)  warn "github MCP entry: disabled. Set enabled: true in $ZCODE_CONFIG"; exit 1 ;;
        WRONG_TYPE) warn "github MCP entry: wrong type (expected stdio with env-sourced wrapper)"; exit 1 ;;
        *) warn "github MCP entry: unknown state '$state'"; exit 1 ;;
    esac
}

do_remove() {
    require_zcode_config
    python3 - <<PYEOF
import json
from collections import OrderedDict
with open("$ZCODE_CONFIG") as f: cfg = json.load(f, object_pairs_hook=OrderedDict)
removed = cfg["mcp"]["servers"].pop("github", None)
with open("$ZCODE_CONFIG", "w") as f: json.dump(cfg, f, indent=2); f.write("\n")
print("REMOVED" if removed is not None else "NOT_PRESENT")
PYEOF
}

case "$ACTION" in
    install) do_install ;;
    check)   do_check ;;
    remove)  do_remove ;;
esac
